# Deployment to Roští.cz

The pilot runs as a classic (non-sleepy) Roští stack with a docker-compose file. The stack runs the API, the Next.js web and PostgreSQL 17; only the web container publishes port 80, and Roští terminates TLS.

## 1. Create the stack

In the Roští admin UI create a **classic** (non-sleepy) stack (pilot: "Small stack", 1 vCPU, 2 GB). The sleepy profile is not usable because the scheduled jobs (cycle closing, consumption, reminders, standing orders and the nightly demo reset) must run continuously.

## 2. Link the project (once per machine)

```bash
rosticli login
rosticli stacks init --no-input --disable-ai --keep --multi --company-id <company> --stack-id <stack> --target production
```

`--keep` preserves our `docker-compose.rosti.yml`. In multi-image mode rosticli names the images `app-` plus the sanitized Dockerfile directory: `app-apps-api` and `app-apps-web`. The frontend is the compose service `apps-web`, which publishes port 80. The API service keeps the name `api`, because the web image proxies `/api` to `http://api:4000`. The state is stored in `.rostistate`, which is git-ignored.

## 3. Upload the environment (once, and whenever it changes)

Create `.env.production` from `infra/rosti/.env.example` (git-ignored; `POSTGRES_PASSWORD` uses letters and digits only, because it is embedded in `DATABASE_URL`), then upload it:

```bash
rosticli stacks push-env --target production
```

## 4. Deploy (every release)

```bash
bash scripts/deploy-rosti.sh production
```

`rosticli stacks push` cannot build our images itself: it runs `docker build -f Dockerfile .` inside `apps/api` and `apps/web`, but the Dockerfiles need the repository root as build context. The script therefore:

1. builds both images locally (`scripts/build-images.sh`, linux/amd64);
2. streams them to the stack with `docker save | ssh … docker load`;
3. runs `rosticli stacks push --no-build`, which uploads the compose file and runs `docker compose up -d`.

## 5. First start

On the first start the API entrypoint runs the migrations and, because `DEMO_MODE=true` and the database is empty, seeds the 90-day demo history. This takes several minutes, and the web returns errors for `/api` until it is done.

## 6. Verify

Open `https://<stack>.rostiapp.cz/api/health`. The owner can log in with the demo credentials and the demo banner offers a manual reset; the nightly reset runs at 02:00 (Europe/Prague).

## Notes

- Secrets belong only in `/srv/stack/.env`, never in the repository or the compose file.
- The nightly demo reset truncates and regenerates the whole database once per business day after 02:00; the jobs tick is skipped while a reset runs and a failed attempt is retried after one hour (at most three attempts per day).
- Roští takes daily snapshots of the stack volume.
- The web image is built with `API_PROXY_TARGET=http://api:4000`, which is the API address inside the compose network.
