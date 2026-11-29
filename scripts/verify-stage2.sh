#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Running Stage 1 regression..."
./scripts/verify-stage1.sh

echo "==> Running Stage 2 coverage check..."
DATABASE_URL="postgresql://asha:asha@localhost:5433/asha" npm --prefix web run test:coverage

echo "==> Stage 2 verification script PASSED."
