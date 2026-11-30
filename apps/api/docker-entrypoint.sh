#!/bin/sh
set -e
node dist/db-migrate.js
if [ "$DEMO_MODE" = "true" ]; then node dist/seed/cli.js demo-if-empty; fi
exec node --enable-source-maps dist/main.js
