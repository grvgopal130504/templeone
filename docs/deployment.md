# Deployment, backup and monitoring

## Deploy with Docker Compose
The images have not been built yet on any machine (Docker was not running). Build and check them on
a test server first.

1. Copy `deploy/prod.env.example` to `deploy/prod.env` and fill it in.
2. Start: `docker compose -f docker-compose.prod.yml --env-file deploy/prod.env up -d --build`
   (migrations run each time the API starts).
3. First time only, create the Super Admin:
   `docker compose -f docker-compose.prod.yml --env-file deploy/prod.env exec api node seeders/seed.js`
4. Put an HTTPS proxy (with a certificate) in front of port 8080. Sign-in does not work over plain HTTP.

After an update that adds permissions, run the seed command again; it never changes existing passwords.

## Backup
Needs the PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) of the same major version as the
server. Set `PG_BIN` to their folder if they are not on the PATH.

```powershell
node --env-file=backend/.env scripts/backup.mjs
```

It writes `backups/<time>/database.dump` and a copy of the uploaded files. Schedule it daily and copy
the folder to another machine. For the Docker stack:

```powershell
docker compose -f docker-compose.prod.yml --env-file deploy/prod.env exec -T db pg_dump -U nexora -Fc nexora > nexora.dump
```

In Windows PowerShell 5.1, `>` damages binary files: run that line in `cmd` or PowerShell 7.

```powershell
docker compose -f docker-compose.prod.yml --env-file deploy/prod.env cp api:/data/uploads ./uploads-backup
```

## Restore
Always into a new, empty database; the script refuses anything else. It then checks that every
journal entry balances.

```powershell
node --env-file=backend/.env scripts/restore.mjs backups/<time> postgresql://user:password@host:5432/nexora_restored
```

Point `DATABASE_URL` at the restored database and copy `backups/<time>/uploads` into `UPLOAD_DIR`
(or set `RESTORE_UPLOAD_DIR` when restoring).

Tested on 29-12-2026 on Windows with PostgreSQL 18: row counts matched the source, no unbalanced
entries, database triggers restored. Practise it again on the production server.

## Logs and monitoring
- The API writes one JSON line per request and per error to standard output (no query strings).
- `GET /api/v1/health` returns 200 only when the database answers. Point an uptime monitor at it.
- Alerts and log storage are not set up.

## Password reset
No email provider is configured, so "Forgot password" sends nothing in production. An
administrator sets a temporary password under **Users**; the person must change it at sign-in.
Keep a second Super Admin account for recovering the first.
