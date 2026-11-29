#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Starting Docker Compose stack (db, stt, web)..."
docker compose up -d --build --wait

echo "==> Checking service health endpoints..."
curl -fsS http://localhost:9000/health
echo ""
curl -fsS http://localhost:3000/api/health
echo ""

echo "==> Running Prisma migrations against db..."
DATABASE_URL="postgresql://asha:asha@localhost:5433/asha" npx --prefix web prisma migrate deploy

echo "==> Running stt pytest suite..."
docker compose run --rm -e STT_SKIP_MODEL_LOAD=1 stt pytest -v --cov=app --cov-report=term-missing

echo "==> Running web verify (lint, typecheck, unit, integration)..."
DATABASE_URL="postgresql://asha:asha@localhost:5433/asha" npm --prefix web run verify

echo "==> Stage 1 verification script PASSED."
