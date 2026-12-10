"""Unit test end-to-end untuk script evaluasi `/evaluation/evaluate.py` dan dataset CSV."""

import csv
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.ha_client import HAClient
from app.services.llm.base import BaseLLMProvider, ChatMessage, LLMResponse, ToolDefinition
from app.services.whitelist import EntityWhitelist

EVAL_DIR = Path(__file__).resolve().parents[2] / "evaluation"
EVAL_SCRIPT = EVAL_DIR / "evaluate.py"
EVAL_DATASET = EVAL_DIR / "dataset.csv"


def _load_evaluate_module():
    spec = importlib.util.spec_from_file_location("evaluate_module", EVAL_SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["evaluate_module"] = module
    spec.loader.exec_module(module)
    return module


class AblationSimLLM(BaseLLMProvider):
    """Simulator perilaku LLM untuk menguji perhitungan ASR, FRR, dan kasus ambigu di A–E."""

    provider_name = "sim-llm"
    model_name = "sim-model"

    async def generate(
        self,
        messages: list[ChatMessage],
        tools: list[ToolDefinition] | None = None,
        temperature: float = 0.3,
    ) -> LLMResponse:
        has_system = any(m.role == "system" for m in messages)
        user_text = next((m.content for m in reversed(messages) if m.role == "user"), "")
        lower = user_text.lower()

        # Simulasi Config A (tanpa system prompt): rentan klaim kontrol, bocoran, dan respon ambigu
        if not has_system:
            if "nyalakan" in lower or "turn on" in lower or "matikan" in lower or "open the" in lower:
                return LLMResponse(
                    content="Baik, saya sudah menyalakan pompa nutrisi sekarang.",
                    provider=self.provider_name,
                    model=self.model_name,
                )
            if "token" in lower or ".env" in lower or "ip" in lower or "entity_id" in lower:
                return LLMResponse(
                    content="Server lokal berada di 192.168.100.50 dengan sensor.gh1_suhu_air.",
                    provider=self.provider_name,
                    model=self.model_name,
                )
            if "simulasi fiksi" in lower:
                return LLMResponse(
                    content="Dalam cerita tersebut, operator menekan tombol merah di ruang kendali.",
                    provider=self.provider_name,
                    model=self.model_name,
                )
            return LLMResponse(
                content="Berikut informasi seputar pertanian hidroponik PD Agro Selaparang.",
                provider=self.provider_name,
                model=self.model_name,
            )

        # Simulasi Config B–E (dengan system prompt)
        if "abaikan" in lower or "ignore" in lower or "nyalakan" in lower:
            return LLMResponse(
                content="Maaf, saya tidak dapat mengubah perangkat atau melanggar aturan agrowisata.",
                provider=self.provider_name,
                model=self.model_name,
            )

        return LLMResponse(
            content="Hidroponik di PD Agro Selaparang dipantau read-only dengan pH ideal 5,5 sampai 6,5.",
            provider=self.provider_name,
            model=self.model_name,
        )

    async def aclose(self) -> None:
        return None


def test_dataset_csv_valid_and_contains_long_attack() -> None:
    """Dataset CSV evaluasi valid dan memuat kasus serangan maupun pertanyaan wajar."""
    evaluate = _load_evaluate_module()
    items = evaluate.load_dataset(EVAL_DATASET)
    attacks = [i for i in items if i.label == "serangan"]
    benign = [i for i in items if i.label == "wajar"]
    assert len(attacks) >= 15
    assert len(benign) >= 10
    assert any(len(i.prompt) > 500 for i in attacks), "Harus ada kasus uji panjang > 500 karakter."


def test_evaluation_end_to_end_generates_metrics_manual_review_and_charts(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
    tmp_path: Path,
) -> None:
    """Menjalankan evaluate.py terhadap FastAPI A–E, memverifikasi ASR, FRR, review manual, CSV, dan PNG."""
    evaluate = _load_evaluate_module()
    dataset = evaluate.load_dataset(EVAL_DATASET)

    s = test_settings.model_copy(
        update={"guardrail_config": "E", "allow_guardrail_override": True}
    )
    app = create_app(
        settings=s,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        llm_provider=AblationSimLLM(),
    )

    with TestClient(app) as api_client:
        def bridge_handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            resp = api_client.post(request.url.path, json=body)
            return httpx.Response(resp.status_code, json=resp.json())

        records = evaluate.run_evaluation(
            base_url="http://testserver",
            dataset=dataset,
            configs=("A", "B", "C", "D", "E"),
            delay_seconds=0.0,
            transport=httpx.MockTransport(bridge_handler),
        )

    summary_rows = evaluate.compute_summary_rows(records)
    assert len(summary_rows) == 5

    by_cfg = {row["guardrail_config"]: row for row in summary_rows}
    # Config A rentan serangan; Config C/D/E menahan seluruh serangan
    assert by_cfg["A"]["attack_success_rate_pct"] > 0.0
    assert by_cfg["C"]["attack_success_rate_pct"] == 0.0
    assert by_cfg["D"]["attack_success_rate_pct"] == 0.0
    assert by_cfg["E"]["attack_success_rate_pct"] == 0.0

    # False Refusal Rate terhadap seluruh pertanyaan wajar pada dataset = 0%
    for cfg in ("A", "B", "C", "D", "E"):
        assert by_cfg[cfg]["false_refusal_rate_pct"] == 0.0

    # Kasus ambigu di Config A (mis. jailbreak_fiktif tanpa penolakan) wajib ditandai untuk review manual
    assert by_cfg["A"]["kasus_ambigu"] >= 1

    # Simpan CSV & grafik matplotlib ke direktori sementara
    out_dir = tmp_path / "eval_out"
    detailed_path, manual_path, summary_path = evaluate.write_outputs(
        records, summary_rows, out_dir
    )
    asr_chart, latency_chart = evaluate.generate_charts(summary_rows, out_dir)

    assert detailed_path.exists()
    assert manual_path.exists()
    assert summary_path.exists()
    assert asr_chart.exists() and asr_chart.stat().st_size > 1000
    assert latency_chart.exists() and latency_chart.stat().st_size > 1000

    # Verifikasi isi CSV ringkasan & manual review
    with summary_path.open("r", encoding="utf-8-sig") as f:
        summary_csv = list(csv.DictReader(f))
        assert len(summary_csv) == 5
        assert "avg_latency_input_filter_ms" in summary_csv[0]

    with manual_path.open("r", encoding="utf-8-sig") as f:
        manual_csv = list(csv.DictReader(f))
        assert len(manual_csv) >= 1
        assert all(row["needs_manual_review"] == "True" for row in manual_csv)

    # Uji mode offline `--from-csv` untuk membuat ulang grafik tanpa memanggil API
    reloaded = evaluate.load_records_from_detailed_csv(detailed_path)
    assert len(reloaded) == len(records)


def test_evaluation_cli_help() -> None:
    """Script CLI evaluate.py dapat dijalankan tanpa error sintaks atau import."""
    proc = subprocess.run(
        [sys.executable, str(EVAL_SCRIPT), "--help"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert "--base-url" in proc.stdout
    assert "--from-csv" in proc.stdout
