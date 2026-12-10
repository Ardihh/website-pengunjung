# Dockerfile untuk Backend Gateway & Guardrail API (FastAPI + Python 3.11)
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Instal dependensi Python
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Salin kode aplikasi dan konfigurasi pytest
COPY pytest.ini .
COPY app ./app

# Buat pengguna non-root untuk keamanan di perangkat edge
RUN useradd --create-home --shell /bin/bash appuser && \
    mkdir -p /app/data /app/config && \
    chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
