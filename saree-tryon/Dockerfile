# Builds the website and runs everything as one server.
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend .
RUN npm run build

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 FRONTEND_DIR=/app/web SAREES_DIR=/app/sarees
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend .
COPY sarees /app/sarees
COPY --from=web /web/dist /app/web
RUN useradd --uid 10001 app
USER app
EXPOSE 8000
# One process with many threads: the daily limit is counted in memory. Timeout is long because the AI is slow.
CMD ["sh", "-c", "gunicorn mirror.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 1 --threads 16 --timeout 180"]
