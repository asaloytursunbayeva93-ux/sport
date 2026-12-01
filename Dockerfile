# SportTop — backend + frontend bitta konteynerda
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app/backend

COPY backend/requirements.txt .
RUN pip install -r requirements.txt

COPY backend/ /app/backend/
COPY frontend/ /app/frontend/

RUN useradd --create-home sporttop && mkdir -p /app/backend/.cache && chown -R sporttop /app/backend/.cache
USER sporttop

EXPOSE 8000
# Ishga tushganda migratsiyalar avtomatik bajariladi (app/seed.py → migrate)
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
