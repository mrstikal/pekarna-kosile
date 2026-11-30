#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
docker build -f apps/api/Dockerfile -t bakery-api:latest . && docker build -f apps/web/Dockerfile -t bakery-web:latest .
