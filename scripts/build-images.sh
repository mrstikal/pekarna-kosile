#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
docker build --platform linux/amd64 -f apps/api/Dockerfile -t app-apps-api:latest . && docker build --platform linux/amd64 -f apps/web/Dockerfile -t app-apps-web:latest .
