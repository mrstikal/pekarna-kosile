# Deployment to Roští.cz

The pilot runs as a classic (non-sleepy) Roští stack with a docker-compose file. The stack runs the API, the Next.js web and PostgreSQL 17; only the web container publishes port 80, and Roští terminates TLS.

## 1. Create the stack

In the Roští admin UI create a **classic** (non-sleepy) stack. The sleepy profile is not usable because the scheduled jobs (cycle closing, consumption, reminders, standing orders and the nightly demo reset) must run continuously.

## 2. Build the images

On a machine with Docker:

```bash
bash scripts/build-images.sh
```

This produces `bakery-api:latest` and `bakery-web:latest`.

## 3. Transfer the images

Either save and load them:

```bash
docker save bakery-api:latest bakery-web:latest | ssh -p <port> root@<stack-host> docker load
```

or use `rosticli stacks push` when it supports the monorepo build context.

## 4. Configure the stack

Paste `docker-compose.rosti.yml` into the Compose tab of the stack and create `/srv/stack/.env` from `infra/rosti/.env.example`:

```sh
POSTGRES_PASSWORD=<strong password>
SESSION_COOKIE_SECURE=true
```

Use letters and digits only for `POSTGRES_PASSWORD`. The password is interpolated into the `DATABASE_URL` connection string, so characters such as `/`, `?`, `#`, `@` or `:` break the URL and the API container will not start.

## 5. Start

Choose "Aktualizovat a spustit". On the first start the API entrypoint runs the migrations and, because `DEMO_MODE=true` and the database is empty, seeds the demo history (this takes several minutes).

## 6. Verify

Open `https://<stack>.rostiapp.cz/api/health`. The owner can log in with the demo credentials and the demo banner offers a manual reset; the nightly reset runs at 02:00 (Europe/Prague).

## Notes

- Secrets belong only in `/srv/stack/.env`, never in the repository or the compose file.
- The nightly demo reset truncates and regenerates the whole database once per business day after 02:00; the jobs tick is skipped while a reset runs and a failed attempt is retried after one hour (at most three attempts per day).
- Roští takes daily snapshots of the stack volume.
- The web image is built with `API_PROXY_TARGET=http://api:4000`, which is the API address inside the compose network.
