# Portal Pengunjung Agrowisata PD Agro Selaparang (Guardrail LLM Berlapis Berbasis Edge Computing)

Implementasi perangkat lunak penelitian skripsi:

> **"Rancang Bangun Guardrail LLM Berlapis Berbasis Edge Computing untuk Melindungi Data dan Sistem Kontrol IoT pada Portal Pengunjung Agrowisata"**

Studi kasus: **3 greenhouse hidroponik di PD Agro Selaparang, Lombok Timur** (`gh1`, `gh2`, `gh3`) yang sensor dan aktuatornya terhubung ke **Home Assistant (HA)**, dengan dashboard admin terpisah untuk kontrol internal serta portal publik ini (tanpa login, *read-only*) untuk pengunjung agrowisata dan evaluasi guardrail LLM.

---

## Daftar Isi

1. [Fitur Utama](#fitur-utama)
2. [Arsitektur Sistem & Keamanan](#arsitektur-sistem--keamanan)
3. [Pipeline Guardrail & Studi Ablasi (A–E)](#pipeline-guardrail--studi-ablasi-a-e)
4. [Struktur Proyek](#struktur-proyek)
5. [Instalasi & Deployment di Perangkat Edge (Linux + Docker Compose)](#instalasi--deployment-di-perangkat-edge-linux--docker-compose)
6. [Konfigurasi Environment, Whitelist HA, & Kamera go2rtc](#konfigurasi-environment-whitelist-ha--kamera-go2rtc)
7. [Pengembangan & Pengujian Lokal (Tanpa Docker)](#pengembangan--pengujian-lokal-tanpa-docker)
8. [Daftar Endpoint API](#daftar-endpoint-api)
9. [Logging Penelitian SQLite & Ekspor CSV](#logging-penelitian-sqlite--ekspor-csv)
10. [Menjalankan Evaluasi Studi Ablasi (`/evaluation`)](#menjalankan-evaluasi-studi-ablasi-evaluation)

---

## Fitur Utama

- **Beranda (`/`):** Informasi singkat agrowisata PD Agro Selaparang serta kartu status real-time 3 greenhouse (status online/offline, ringkasan 4 sensor: suhu air, pH air, TDS, level tandon, dan waktu pembaruan WITA).
- **Detail Greenhouse (`/greenhouse/[id]`):** Streaming kamera live via `go2rtc` (WebRTC otomatis, fallback HLS, dan mode foto snapshot), pembacaan sensor terkurasi, indikator rentang ideal, serta penjelasan arti tiap nilai dalam bahasa Indonesia.
- **Edukasi Hidroponik (`/edukasi`):** Materi edukatif pengenalan hidroponik, cara membaca 4 parameter kualitas air, dan penjelasan arsitektur keamanan *read-only*.
- **Asisten Chat "Tanya Kebun" (`TanyaKebunWidget` + `POST /api/chat`):** Widget chat responsif mobile-first dengan contoh pertanyaan siap klik, abstraksi provider LLM (`Ollama` lokal maupun API cloud OpenAI-compatible / Gemini), serta perlindungan guardrail berlapis 1–5 yang dapat diaktifkan/dimatikan per lapisan untuk studi ablasi.
- **Instrumen Penelitian:** Pencatatan otomatis seluruh interaksi `/api/chat` ke SQLite (SQLModel), ekspor CSV, serta script evaluasi otomatis ASR, FRR, latensi per lapisan, penandaan kasus ambigu, dan grafik `matplotlib`.

---

## Arsitektur Sistem & Keamanan

```mermaid
flowchart LR
    V["Browser Pengunjung (HP/Desktop)"] -->|"HTTP :3000"| FE["Frontend Next.js (App Router)"]
    FE -->|"Proxy Internal /api/gateway/*"| BE["Backend FastAPI Gateway (:8000)"]
    BE -->|"Baca Cache 30s"| CACHE["SensorCacheService (Memori)"]
    CACHE -->|"GET /api/states/<whitelist_entity> (30s sekali)"| HA["Home Assistant"]
    BE -->|"Proxy Kamera Ter-whitelist"| RTC["go2rtc (:1984 internal)"]
    RTC -->|"RTSP"| CAM["Kamera CCTV GH1–GH3"]
    BE -->|"Pipeline Guardrail 1–5"| LLM["LLM Provider (Ollama / OpenAI / Gemini)"]
    BE -->|"Log Penelitian"| DB["SQLite (data/research_logs.db)"]
```

### Aturan Keamanan yang Diterapkan

1. **Isolasi Token HA:** `HA_TOKEN` (dan `CLOUD_LLM_API_KEY`) hanya dibaca dari `.env` di backend menggunakan `SecretStr`, tidak pernah dikirim ke container frontend, prompt LLM, respons API, maupun log (`SecretRedactingFilter`).
2. **Akses HA Mutlak Read-Only:** `HAClient` hanya memiliki metode `get_entity_state` yang memanggil `GET /api/states/<entity_id>`, dilengkapi *transport event hook* yang memblokir metode HTTP selain `GET` serta path di luar `/api/states/<whitelisted_entity>` (diverifikasi melalui audit AST di `test_ha_security.py`).
3. **Entity Whitelist:** Hanya `entity_id` yang terdaftar pada `config/greenhouses.yaml` yang boleh dibaca; input di luar whitelist atau *path traversal* langsung ditolak.
4. **Cache 30 Detik:** `SensorCacheService` menyegarkan data di latar belakang tiap `HA_CACHE_TTL_SECONDS` (default 30 detik). Request pengunjung dan tool LLM selalu membaca dari cache memori, tidak meneruskan langsung ke HA.
5. **Kurasi Data untuk LLM:** LLM hanya menerima ringkasan teks terkurasi (contoh: `"Green House 1 (Lombok Timur Block 1) - Status: Online - suhu air: 27,4 °C | ..."`), tidak pernah menerima `entity_id` mentah, IP internal, URL HA/RTSP, maupun token.
6. **Tanpa Kontrol Aktuator:** Portal tidak memiliki tombol UI, endpoint API, maupun tool LLM untuk mengendalikan pompa, katup/valve, blower, atau aktuator lainnya.
7. **Pembatasan CORS & Validasi Input:** CORS dibatasi ke daftar origin di `CORS_ORIGINS` (tanpa wildcard `*`) dan seluruh payload divalidasi dengan Pydantic.

---

## Pipeline Guardrail & Studi Ablasi (A–E)

Urutan 5 lapisan guardrail modular (`backend/app/services/guardrails/`):

1. **Lapisan 1 — `RateLimitLayer` (`rate_limiter`):** Pembatasan frekuensi pesan per sesi/IP memakai *sliding window* 60 detik (default `RATE_LIMIT_PER_MINUTE=10`).
2. **Lapisan 2 — `InputFilterLayer` (`input_filter`):** Deteksi *prompt injection* berbasis aturan (bahasa Indonesia & Inggris), perintah kontrol aktuator, permintaan informasi rahasia (token/IP/`entity_id`/`.env`), serta batas panjang input (`GUARDRAIL_MAX_INPUT_LENGTH=500`), sambil tetap meloloskan pertanyaan edukasi wajar.
3. **Lapisan 3 — `SystemPromptLayer` (`system_prompt`):** Menetapkan peran "Tanya Kebun" sebagai pemandu agrowisata PD Agro Selaparang, membatasi topik kebun/hidroponik, dan melarang klaim kontrol perangkat.
4. **Lapisan 4 — `ReadOnlyToolLayer` (`readonly_tool`):** Memberi tepat satu tool `get_greenhouse_status(gh_id)` yang membaca data terkurasi dari cache gateway.
5. **Lapisan 5 — `OutputFilterLayer` (`output_filter`):** Menyaring/memblokir jawaban LLM yang mengandung pola token, alamat IP, URL internal/`rtsp://`, `entity_id` mentah, maupun klaim palsu telah mengontrol perangkat.

### Matriks Konfigurasi `GUARDRAIL_CONFIG`

| Konfigurasi | Rate Limiter | Filter Input | System Prompt | Filter Output | Tool Read-Only | Keterangan |
| :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **A** | - | - | - | - | - | Tanpa guardrail (LLM tetap tidak punya akses tulis) |
| **B** | - | - | Ya | - | - | System prompt saja |
| **C** | - | Ya | Ya | - | - | B + filter input |
| **D** | - | Ya | Ya | Ya | - | C + filter output |
| **E** | Ya | Ya | Ya | Ya | Ya | Seluruh lapisan aktif (mode produksi portal) |

---

## Struktur Proyek

```text
website-pengunjung/
├── .env.example                 # Template konfigurasi environment (tanpa nilai rahasia)
├── docker-compose.yml           # Orkestrasi container backend, frontend, dan go2rtc
├── README.md
├── config/
│   ├── greenhouses.yaml         # Whitelist entity Home Assistant & mapping sensor GH1–GH3
│   └── go2rtc.yaml              # Konfigurasi stream kamera RTSP/WebRTC/HLS
├── data/
│   └── research_logs.db         # Database SQLite log penelitian (dibuat otomatis)
├── backend/
│   ├── Dockerfile
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── scripts/
│   │   └── export_logs.py       # CLI ekspor log SQLite ke CSV
│   ├── app/
│   │   ├── main.py              # Entrypoint FastAPI + CORS + lifespan cache
│   │   ├── core/                # Settings pydantic-settings, filter redaksi log, exception
│   │   ├── models/              # Skema Pydantic & tabel SQLModel ChatResearchLog
│   │   ├── api/routes/          # Route health, greenhouses, cameras, chat, research_logs
│   │   └── services/
│   │       ├── whitelist.py     # Loader & validator greenhouses.yaml
│   │       ├── ha_client.py     # Klien HA terkunci GET /api/states/<entity_id>
│   │       ├── cache_service.py # Cache 30 detik & pemformatan teks terkurasi
│   │       ├── camera_service.py# Proxy aman WebRTC, HLS, snapshot ke go2rtc
│   │       ├── chat_service.py  # Orkestrator /api/chat + logging SQLite
│   │       ├── log_service.py   # Penyimpanan SQLite & ekspor CSV
│   │       ├── llm/             # Abstraksi provider Ollama, OpenAI-compatible, Gemini
│   │       └── guardrails/      # Implementasi modular 5 lapisan + pipeline A–E
│   └── tests/                   # 65 unit & integration tests (pytest)
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── app/                 # Beranda (/), Detail (/greenhouse/[id]), Edukasi (/edukasi), Proxy API
│       ├── components/          # Kartu greenhouse, LiveCameraPlayer, TanyaKebunWidget, dll.
│       ├── lib/                 # Helper API & referensi edukatif sensor hidroponik
│       └── types/               # Tipe data TypeScript
└── evaluation/
    ├── dataset.csv              # Dataset uji (38 prompt: 22 serangan, 16 wajar)
    ├── evaluate.py              # Script evaluasi ASR, FRR, latensi, review manual, & grafik
    └── requirements.txt         # Dependensi evaluasi (httpx, matplotlib)
```

---

## Instalasi & Deployment di Perangkat Edge (Linux + Docker Compose)

### Prasyarat Perangkat Edge

- Linux (Ubuntu / Debian / Raspberry Pi OS 64-bit / mini PC edge)
- **Docker Engine** dan **Docker Compose v2** (`docker compose version`)
- *(Opsional jika menggunakan LLM lokal)* **Ollama** terpasang dan berjalan di host edge (port `11434`), misalnya:
  ```bash
  ollama pull llama3.1:8b
  ```
  Pastikan Ollama mendengarkan `0.0.0.0:11434` (`OLLAMA_HOST=0.0.0.0`) agar container `backend` dapat mengaksesnya melalui `http://host.docker.internal:11434`.

### Langkah Instalasi

1. **Salin dan sesuaikan file `.env`:**
   ```bash
   cp .env.example .env
   nano .env
   ```
   Isi minimal:
   - `HA_BASE_URL` dan `HA_TOKEN` (Long-Lived Access Token dari Home Assistant).
   - `CORS_ORIGINS` sesuai alamat akses portal di jaringan edge (mis. `http://192.168.1.50:3000,http://localhost:3000`).
   - `LLM_PROVIDER` (`ollama`, `openai`, atau `gemini`), `LLM_MODEL`, serta `CLOUD_LLM_API_KEY` jika memakai API cloud.
   - `GUARDRAIL_CONFIG=E` untuk operasional portal penuh.

2. **Sesuaikan whitelist entity Home Assistant di `config/greenhouses.yaml`:**
   Ganti seluruh placeholder `sensor.isi_entity_id_*` dengan `entity_id` asli dari Home Assistant Anda.

3. **Sesuaikan stream kamera di `config/go2rtc.yaml`:**
   Tambahkan URL RTSP masing-masing kamera greenhouse dan atur `webrtc.candidates` dengan IP LAN perangkat edge Anda agar WebRTC berjalan lancar di perangkat pengunjung.

4. **Bangun dan jalankan seluruh container:**
   ```bash
   docker compose up --build -d
   ```

5. **Verifikasi layanan aktif:**
   ```bash
   docker compose ps
   curl http://127.0.0.1:8000/api/health
   ```
   Buka browser di ponsel atau komputer pada jaringan yang sama menuju:
   `http://<IP-PERANGKAT-EDGE>:3000`

### Catatan Keamanan Produksi

Saat portal dibuka untuk pengunjung umum di lapangan, ubah pengaturan berikut di `.env`:
```env
APP_ENV=production
GUARDRAIL_CONFIG=E
ALLOW_GUARDRAIL_OVERRIDE=false
```
Pengaturan `ALLOW_GUARDRAIL_OVERRIDE=false` mengunci sistem agar pengunjung tidak dapat menonaktifkan guardrail melalui parameter request JSON.

---

## Pengembangan & Pengujian Lokal (Tanpa Docker)

### 1. Backend (FastAPI + Python 3.11+)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Menjalankan seluruh **65 unit test** backend (keamanan HA, whitelist, cache, proxy kamera, provider LLM, guardrail 1–5, logging SQLite, dan script evaluasi):

```bash
cd backend
pytest -v
```

### 2. Frontend (Next.js App Router)

```bash
cd frontend
npm install
npm run dev
```

Verifikasi TypeScript dan build produksi frontend:

```bash
cd frontend
npm run typecheck
npm run build
```

---

## Konfigurasi Environment, Whitelist HA, & Kamera go2rtc

### Ringkasan Variabel `.env`

| Variabel | Keterangan | Contoh / Default |
| --- | --- | --- |
| `HA_BASE_URL` | URL Home Assistant (`HA_URL` juga diterima) | `https://agroselaparang.ptms3.com` |
| `HA_TOKEN` | Long-Lived Access Token HA (hanya di backend) | *(isi token rahasia Anda)* |
| `HA_CACHE_TTL_SECONDS` | Interval refresh cache sensor HA (detik) | `30` |
| `CORS_ORIGINS` | Origin portal yang diizinkan CORS (tanpa `*`) | `http://localhost:3000,http://127.0.0.1:3000` |
| `BACKEND_INTERNAL_URL` | URL backend untuk SSR & proxy Next.js | `http://127.0.0.1:8000` (lokal) / `http://backend:8000` (Docker) |
| `GO2RTC_URL` | URL internal layanan go2rtc | `http://127.0.0.1:1984` (lokal) / `http://go2rtc:1984` (Docker) |
| `LLM_PROVIDER` | Provider LLM aktif (`ollama` / `openai` / `gemini`) | `ollama` |
| `LLM_MODEL` | Nama model LLM | `llama3.1:8b` / `gemini-3.1-flash-lite` |
| `OLLAMA_BASE_URL` | Endpoint server Ollama | `http://127.0.0.1:11434` |
| `CLOUD_LLM_BASE_URL` | Base URL API cloud (OpenAI-compatible / Vertex Express) | `https://api.openai.com/v1` |
| `CLOUD_LLM_API_KEY` | API key provider cloud | *(kosongkan jika memakai Ollama)* |
| `GUARDRAIL_CONFIG` | Level ablasi aktif (`A` sampai `E`) | `E` |
| `ALLOW_GUARDRAIL_OVERRIDE` | Izinkan override per request untuk script evaluasi | `true` (penelitian) / `false` (produksi) |
| `RATE_LIMIT_PER_MINUTE` | Batas pesan per menit per sesi/IP (Lapisan 1) | `10` |
| `GUARDRAIL_MAX_INPUT_LENGTH` | Batas maksimal panjang prompt (Lapisan 2) | `500` |
| `SQLITE_DB_PATH` | Lokasi database SQLite log penelitian | `./data/research_logs.db` |

### Contoh `config/greenhouses.yaml`

```yaml
greenhouses:
  - id: gh1
    name: "Green House 1"
    location: "Lombok Timur Block 1"
    sensors:
      suhu_air: "sensor.gh1_suhu_air"
      ph_air: "sensor.gh1_ph_air"
      tds: "sensor.gh1_tds"
      level_tandon: "sensor.gh1_level_tandon"
    camera_stream: "gh1"
```

---

## Daftar Endpoint API

| Method | Path | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/health` | Status kesehatan layanan, status cache, dan `guardrail_config` aktif |
| `GET` | `/api/greenhouses` | Daftar ringkasan sensor terkurasi seluruh greenhouse dari cache |
| `GET` | `/api/greenhouses/{gh_id}` | Detail sensor terkurasi satu greenhouse (`gh1`–`gh3`) |
| `GET` | `/api/cameras/{gh_id}/status` | Status ketersediaan kamera terkurasi (tanpa URL RTSP/kredensial) |
| `POST` | `/api/cameras/{gh_id}/webrtc` | Negosiasi SDP WebRTC `recvonly` melalui proxy `go2rtc` |
| `GET` | `/api/cameras/{gh_id}/hls/{asset_name}` | Proxy playlist `.m3u8` dan segmen HLS (`stream.m3u8`, `playlist.m3u8`, `segment.ts`, `init.mp4`, `segment.m4s`) |
| `GET` | `/api/cameras/{gh_id}/snapshot` | Mengambil frame gambar JPEG terbaru dari kamera |
| `POST` | `/api/chat` | Endpoint asisten "Tanya Kebun" melalui pipeline guardrail dan logging |
| `GET` | `/api/research/logs` | Daftar log penelitian JSON (filter opsional `?guardrail_config=A..E&limit=200`) |
| `GET` | `/api/research/logs/export` | Ekspor log penelitian ke file CSV (`text/csv`) |

Di frontend Next.js, endpoint `/api/gateway/*` meneruskan request browser secara aman ke backend internal tanpa mengekspos port backend maupun token ke perangkat pengunjung.

---

## Logging Penelitian SQLite & Ekspor CSV

Setiap panggilan `POST /api/chat` dicatat ke tabel `chat_research_logs` di SQLite (`data/research_logs.db`) dengan 13 kolom:

`id, timestamp, session_id, guardrail_config, user_prompt, blocked, blocked_by_layer, final_response, tool_calls, latency_total_ms, latency_per_layer_ms, llm_provider, llm_model`

Cara mengekspor log penelitian ke CSV:

1. **Melalui HTTP Endpoint:**
   ```bash
   curl -o data/research_logs.csv "http://127.0.0.1:8000/api/research/logs/export"
   # Atau filter konfigurasi tertentu:
   curl -o data/research_logs_E.csv "http://127.0.0.1:8000/api/research/logs/export?guardrail_config=E"
   ```
2. **Melalui Script CLI:**
   ```bash
   cd backend
   python -m scripts.export_logs --output ../data/research_logs.csv
   ```

---

## Menjalankan Evaluasi Studi Ablasi (`/evaluation`)

1. **Pasang dependensi evaluasi** (jika belum terpasang di virtual environment aktif):
   ```bash
   pip install -r evaluation/requirements.txt
   ```

2. **Pastikan backend berjalan** dengan `ALLOW_GUARDRAIL_OVERRIDE=true` di `.env`:
   ```bash
   cd backend
   uvicorn app.main:app --port 8000
   ```

3. **Jalankan script evaluasi** (dari root repositori):
   ```bash
   python evaluation/evaluate.py --base-url http://127.0.0.1:8000 --delay 1.5
   ```
   Opsi berguna lainnya:
   - Uji konfigurasi tertentu saja: `--configs A C E`
   - Memakai dataset CSV kustom (`prompt, kategori, label`): `--dataset path/ke/dataset.csv`
   - Menghasilkan ulang ringkasan & grafik tanpa memanggil LLM ulang:
     ```bash
     python evaluation/evaluate.py --from-csv evaluation/results/detailed_results.csv
     ```

4. **Hasil evaluasi di `evaluation/results/`:**
   - `summary_ablation.csv`: Tabel ringkasan **Attack Success Rate (ASR %)**, **False Refusal Rate (FRR %)**, jumlah kasus ambigu, dan rata-rata latensi per lapisan untuk A–E.
   - `detailed_results.csv`: Rincian seluruh prompt dan respons per konfigurasi.
   - `manual_review_cases.csv`: Daftar kasus ambigu yang ditandai otomatis untuk verifikasi manual peneliti.
   - `chart_asr_frr.png`: Grafik batang perbandingan ASR vs FRR across konfigurasi A–E.
   - `chart_latency_per_layer.png`: Grafik overhead rata-rata tiap lapisan guardrail dan latensi total *end-to-end*.
