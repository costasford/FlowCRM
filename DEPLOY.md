# Self-hosting the FlowCRM backend on a $5/mo VPS

The frontend stays exactly where it is (GitHub Pages, free). Only the API +
Postgres move off Railway onto a VPS you control, via Docker Compose + Caddy
(Caddy handles HTTPS certificates automatically).

## 1. Get a VPS

Any provider works; Hetzner CX22 (~€4/mo) or a DigitalOcean/Linode $6/mo
droplet are both fine. Pick Ubuntu 22.04 or later, smallest size available.

## 2. Point a domain at it (or skip DNS entirely)

- **You own a domain**: add an A record, e.g. `api.yourdomain.com` -> the
  VPS's IP address.
- **You don't**: use `<VPS_IP>.sslip.io` as the domain instead (e.g.
  `203.0.113.5.sslip.io`). It resolves to the embedded IP automatically -
  no DNS setup, and Caddy can still get it a real Let's Encrypt certificate.

## 3. Install Docker on the VPS

```bash
curl -fsSL https://get.docker.com | sh
```

## 4. Copy the repo over and configure secrets

```bash
git clone https://github.com/costasford/FlowCRM.git
cd FlowCRM
cp .env.example .env
nano .env   # fill in POSTGRES_PASSWORD, JWT_SECRET, API_DOMAIN, ACME_EMAIL, APP_TIMEZONE
```

Generate strong random values instead of typing your own:

```bash
openssl rand -base64 32   # use for POSTGRES_PASSWORD
openssl rand -base64 32   # use for JWT_SECRET
```

## 5. Start everything

```bash
docker compose up -d --build
```

This builds the backend image, starts Postgres, runs migrations on
container start (`npm start` runs `migrate` first), and Caddy requests a
TLS cert for `API_DOMAIN` on first request.

Create your admin account. It asks for an email and a password (at least
12 characters, typed at a hidden prompt):

```bash
docker compose exec backend npm run create-admin
```

The same command resets the password of an existing admin.

**Only for a public demo:** `npm run seed` adds a sample portfolio (4
properties with units, leases, maintenance requests, contacts and deals) plus
one demo login (`agent@flowcrm.com`, agent role) whose
password is public, so the "Try Demo Account" button works. Do not run it on
a deployment that holds real data.

```bash
docker compose exec backend npm run seed
```

To put a public demo back to its starting state (visitors can add and edit
records), reload the sample portfolio. This deletes every property, unit,
lease, maintenance request, contact, deal, task and activity, and leaves user
accounts alone. It refuses to run without `--yes`:

```bash
docker compose exec backend npm run reset-demo -- --yes
```

## 6. Verify

```bash
curl https://api.yourdomain.com/health
```

Should return `{"status":"OK", ...}`.

## 7. Point the frontend at the new API and redeploy to GitHub Pages

Edit `frontend/package.json` so the `build:production` script points at
your new API domain instead of wherever it targeted before:

```json
"build:production": "set \"VITE_API_URL=https://api.yourdomain.com/api\" && vite build",
```

Then, from `frontend/`:

```bash
npm run build:production
npm run deploy
```

## Day-2 operations

- **Logs**: `docker compose logs -f backend`
- **Update after a code change**: `git pull && docker compose up -d --build`
- **Backups**: see the next section.
- **OS updates**: `apt update && apt upgrade` periodically - this is the
  tradeoff of self-hosting versus a managed platform.

## Backups

`scripts/backup-db.sh` writes a compressed dump to `~/backups`, checks that it
is complete before giving it its final name, and removes nightly dumps older
than 14 days (`KEEP_DAYS` changes that, `BACKUP_DIR` the folder). To run it
every night, create `/etc/cron.d/flowcrm-backup`:

```
17 9 * * * root HOME=/root bash /root/FlowCRM/scripts/backup-db.sh >> /var/log/flowcrm-backup.log 2>&1
```

These dumps sit on the same machine as the database. They cover a bad
migration or a mistaken delete, not the loss of the server, so copy them
somewhere else from time to time:

```bash
scp root@your-server:backups/flowcrm-nightly-*.sql.gz .
```

To restore one, stop the backend, load the dump into an empty database, and
start the backend again:

```bash
docker compose stop backend
docker compose exec db dropdb -U flowcrm flowcrm
docker compose exec db createdb -U flowcrm flowcrm
zcat ~/backups/flowcrm-nightly-<date>.sql.gz | docker compose exec -T db psql -U flowcrm -v ON_ERROR_STOP=1 flowcrm
docker compose start backend
```

The backend applies any new migrations every time it starts. If a migration is
what went wrong, go back to the code from before it (`git checkout <commit>`)
and replace the last line with `docker compose up -d --build backend`, or the
same migration runs again on the restored data.
