#!/usr/bin/env bash
# Deploys the monorepo to the Roští stack of a .rostistate target (default: production).
#
# rosticli builds each image inside its Dockerfile directory (`cd apps/api && docker build -f Dockerfile .`),
# but our Dockerfiles need the repository root as build context (pnpm workspace). So the images are built here
# with the root context, streamed to the stack over SSH, and rosticli only uploads docker-compose.rosti.yml
# and runs `docker compose up -d` (`push --no-build`).
#
# Prerequisites: `rosticli login`, `rosticli stacks init --keep --multi --stack-id <id> --target <target>`,
# and `.env.<target>` uploaded with `rosticli stacks push-env --target <target>` (see docs/deployment.md).
set -euo pipefail
cd "$(dirname "$0")/.."
TARGET="${1:-production}"
KEY="${ROSTI_SSH_KEY:-$HOME/.config/rosti/ssh/id_ed25519}"

read -r SSH_HOST SSH_PORT SSH_USER < <(node -e '
  const state = JSON.parse(require("fs").readFileSync(".rostistate", "utf8"));
  const target = (state.targets ?? {})[process.argv[1]];
  if (!target?.ssh) { console.error(`Target ${process.argv[1]} has no SSH endpoint in .rostistate.`); process.exit(1); }
  console.log(target.ssh.hostname, target.ssh.port, target.ssh.username);
' "$TARGET")

echo "==> Building images (linux/amd64, repository root as context)"
bash scripts/build-images.sh

echo "==> Streaming images to ${SSH_USER}@${SSH_HOST}:${SSH_PORT}"
docker save app-apps-api:latest app-apps-web:latest | gzip -1 \
  | ssh -i "$KEY" -p "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=accept-new "${SSH_USER}@${SSH_HOST}" 'gunzip | docker load'

echo "==> Uploading compose and starting the stack"
rosticli stacks push --no-input --no-build --target "$TARGET"
