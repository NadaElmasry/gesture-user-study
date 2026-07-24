# Multi-stage build: compile the React app, then ship it inside the FastAPI
# image so one container serves API + frontend + (local-fallback) media.
FROM node:22-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist

ENV STUDY_FRONTEND_DIST=/app/frontend/dist
ENV STUDY_DB_PATH=/data/study.db
ENV STUDY_MEDIA_DIR=/app/backend/media
# Set these at deploy time (see README): STUDY_ADMIN_TOKEN, STUDY_VIDEO_BASE_URL,
# STUDY_CORS_ORIGINS.

VOLUME ["/data"]
EXPOSE 8000
# Shell form (not exec form) so ${PORT} expands - needed for PaaS hosts that
# assign a port at runtime. Defaults to 8000 for local/VM/docker-compose use.
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
