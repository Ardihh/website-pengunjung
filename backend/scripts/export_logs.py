"""Script CLI untuk mengekspor log penelitian SQLite ke file CSV."""

import argparse
from pathlib import Path

from app.core.config import Settings
from app.services.log_service import ResearchLogService


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Ekspor log penelitian /api/chat dari SQLite ke file CSV."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("../data/research_logs.csv"),
        help="Path file output CSV (default: ../data/research_logs.csv).",
    )
    parser.add_argument(
        "--config",
        choices=["A", "B", "C", "D", "E"],
        default=None,
        help="Filter opsional berdasarkan konfigurasi guardrail A–E.",
    )
    args = parser.parse_args()

    settings = Settings()
    db_path = settings.resolve_sqlite_db_path()
    log_service = ResearchLogService(db_path=db_path)
    try:
        count = log_service.export_csv_file(args.output, guardrail_config=args.config)
        print(f"Berhasil mengekspor {count} baris log ke {args.output.resolve()}")
    finally:
        log_service.close()


if __name__ == "__main__":
    main()
