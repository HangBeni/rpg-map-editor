# Publish Realm Forge on an Oracle Cloud VM

This guide assumes Ubuntu 24.04, a public IPv4 address, and working SSH access.
Run commands on the VM unless a step says **Mac**. Run each command separately.
No domain purchase is required: three free DuckDNS hostnames work.

The stack is one Bun app process, PostgreSQL 17, RustFS and Caddy. Resend remains
external. Only Caddy publishes ports, on TCP 80 and 443. PostgreSQL, the app and
RustFS have no directly published host ports. Do not scale the app: presence and
audio coordination contain process-local state.

## 1. Install Docker Engine

If `sudo docker compose version` already works, skip installation. Otherwise use
[Docker's Ubuntu apt repository instructions](https://docs.docker.com/engine/install/ubuntu/#install-using-the-apt-repository).
Install Docker Engine, Buildx and the Compose plugin, not Docker Desktop on the VM.
If another Docker installation exists, follow the linked conflict-removal guidance
first; do not delete existing Docker volumes.

Verify the CLI and enable Docker at boot:

```bash
sudo docker compose version
sudo systemctl enable --now docker
```

The commands below use `sudo`, so adding your account to the Docker group is not
required. Build on the VM so native dependencies match its CPU architecture.

## 2. Set up three public hostnames

For DuckDNS:

1. Sign in at <https://www.duckdns.org/>.
2. Register three available names, for example `realm-forge-example`,
   `realm-forge-assets-example`, and `realm-forge-admin-example`.
3. Set **all three** names to the Oracle VM's public IPv4, not its private `10.x.x.x`
   address or your home's IP. DuckDNS may initially detect your home's IP because
   you are configuring it from your Mac; replace it with the VM's public IP.
4. Keep the DuckDNS account token private. It is not needed by this Compose file.

For an existing domain, create A records for the app, storage and editor hostnames, all
pointing to the VM's public IPv4. Use DNS-only records for this direct setup.
Preserve Resend's existing MX/TXT verification records. Remove stale AAAA records
unless IPv6 is configured and reachable on the VM too.

Verify **on your Mac** after DNS updates propagate, substituting your own names:

```bash
dig +short A realm-forge-example.duckdns.org
dig +short A realm-forge-assets-example.duckdns.org
dig +short A realm-forge-admin-example.duckdns.org
```

All three must return the VM's public IP. No updater is needed while that IP stays
assigned; update DNS if you replace or reassign the address.

## 3. Allow public HTTP and HTTPS

In Oracle Console, open the VM's **Networking** tab, click its subnet, open the
attached security list and add two stateful ingress rules:

| Source CIDR | Protocol | Source ports | Destination port |
| ----------- | -------- | ------------ | ---------------- |
| `0.0.0.0/0` | TCP      | All          | `80`             |
| `0.0.0.0/0` | TCP      | All          | `443`            |

Keep SSH TCP 22 restricted to your current home public IP with `/32`. Keep
database 5432, app 3000, storage 9000/9001 and RustDesk 21118 closed publicly.
Ensure the subnet's route table has `0.0.0.0/0` targeting an enabled Internet
Gateway and permits outbound internet traffic, including DNS, HTTPS and Resend.

Do not flush Ubuntu's firewall or enable a replacement blindly over SSH.
If the VM has additional host firewall restrictions, allow TCP 80/443 through
the applicable Docker forwarding rules. Docker-published ports can bypass UFW;
use Oracle's ingress rules as the outer boundary. See
[Docker's firewall guidance](https://docs.docker.com/engine/install/ubuntu/#firewall-limitations).

## 4. Copy the project to the VM

Install Git if needed:

```bash
sudo apt update
sudo apt install -y git make
```

Clone the repository into your home directory:

```bash
git clone https://github.com/HangBeni/rpg-map-editor.git
cd rpg-map-editor
```

Use your normal GitHub authentication if the repository is private. Do not copy
your Mac's SSH private key to the VM. The deployment files must be committed and
pushed before cloning, or transferred separately.

## 5. Configure production secrets

On the VM, in `~/rpg-map-editor`:

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

The shared template defaults to development. For production set the values below;
Compose derives internal hosts, ports and public auth/storage URLs automatically.
Set `COMPOSE_PROJECT_NAME=rpg-map-editor-prod` to isolate production volumes.
Use `.env.local` only for host-side development; it is excluded from images.

Set these values:

| Variable                     | Value                                                |
| ---------------------------- | ---------------------------------------------------- |
| `APP_DOMAIN`                 | App hostname, without `https://` or a path           |
| `S3_DOMAIN`                  | Different storage hostname, without a scheme or path |
| `ACME_EMAIL`                 | Your real email for certificate administration       |
| `CADDY_EDITOR_DOMAIN`        | Separate editor hostname, without a scheme or path   |
| `CADDY_EDITOR_PASSWORD_HASH` | Bcrypt hash of a separate administrator password     |
| `POSTGRES_PASSWORD`          | Newly generated database password                    |
| `BETTER_AUTH_SECRET`         | Newly generated, persistent auth secret              |
| `S3_ACCESS_KEY_ID`           | Newly generated storage access key                   |
| `S3_SECRET_ACCESS_KEY`       | Separately generated storage secret                  |
| `RESEND_API_KEY`             | Your existing Resend API key                         |
| `EMAIL_FROM`                 | Your existing verified Resend sender                 |
| `OWNER_EMAIL`                | Your real owner email                                |

A minimal production `.env` looks like this (replace every placeholder):

```dotenv
COMPOSE_PROJECT_NAME=rpg-map-editor-prod
DOCKER_IMAGE_TAG=local
PORT=3000
APP_DOMAIN=realm-forge-example.duckdns.org
S3_DOMAIN=realm-forge-assets-example.duckdns.org
ACME_EMAIL=you@example.com
CADDY_EDITOR_DOMAIN=realm-forge-admin-example.duckdns.org
CADDY_EDITOR_PASSWORD_HASH='REPLACE_WITH_COMPLETE_BCRYPT_HASH'
POSTGRES_USER=rpg
POSTGRES_DB=rpg
POSTGRES_PASSWORD=REPLACE_WITH_RANDOM_SECRET
BETTER_AUTH_SECRET=REPLACE_WITH_DIFFERENT_RANDOM_SECRET
S3_ACCESS_KEY_ID=REPLACE_WITH_RANDOM_ACCESS_KEY
S3_SECRET_ACCESS_KEY=REPLACE_WITH_DIFFERENT_RANDOM_SECRET
S3_BUCKET=rpg-map-editor
RESEND_API_KEY=re_REPLACE_WITH_YOUR_KEY
EMAIL_FROM="Realm Forge <onboarding@your-verified-domain.com>"
OWNER_EMAIL=you@example.com
```

Generate the editor password hash interactively without starting a proxy:

```bash
sudo docker run --rm -it caddy:2.11.4-alpine caddy hash-password
```

Paste the complete hash inside single quotes in `.env`. The editor username is
`admin`. See [the Caddy editor guide](caddy-editor.md) for access checks and
migration from the earlier separate runtime file.

`PORT` is the app's **internal container port**, shared with Caddy and its health
check. Keep it above 1023 for the non-root app. It does not open a VM port: visitors
still use HTTPS on 443. `EXPOSE 3000` in the Dockerfile documents the default only.
The production Compose file supplies `POSTGRES_HOST=postgres`, `POSTGRES_PORT=5432`,
`POSTGRES_SSL=false`, auth URLs/origins from `APP_DOMAIN`, and storage HTTPS on
`S3_DOMAIN:443`. The development host/URL fields in the shared template are therefore
ignored in production. `VITE_PUBLIC_AUTH_BASE_URL` is supplied at image build time.

Keep `.env.local` on your development machine and `.env` on the VM. For development,
copy the entire template, fill in Resend, and leave both database URL overrides empty
when using local PostgreSQL. If changing local `PORT`, update `BETTER_AUTH_URL`
and `VITE_PUBLIC_AUTH_BASE_URL` to match. Development Docker binds
PostgreSQL and RustFS to loopback using `POSTGRES_PORT` and `S3_PORT`; use SSH tunnels
if accessing them remotely. Exported shell variables override Compose env files,
so unset stale overrides before deploying.

Generate each secret separately, then paste it into the appropriate variable:

```bash
openssl rand -hex 32
```

Keep `COMPOSE_PROJECT_NAME` stable: changing it selects different volumes and
can make the site look empty. Keep the auth secret stable across updates too.
For an existing installation, retain its auth secret and storage bucket name.

Compose derives auth URLs and accepted origins from `APP_DOMAIN`. It uses local
PostgreSQL directly and never passes Neon URLs or Vercel flags into the app.
Only the public auth URL is passed into the image build; secrets are runtime
environment variables. `.dockerignore` excludes environment files from images.

Do not run `bun db:seed` in production. It creates demo users with known passwords.
Public signup remains enabled by the existing app. Currently only `OWNER_EMAIL`
receives signup verification; other new accounts are automatically verified.

## 6. Validate configuration and build

Define this shortcut in the VM's current shell. Repeat it after opening a new SSH
session, and always run it from the project directory:

```bash
alias dc='sudo docker compose --env-file .env -f docker-compose.prod.yml'
```

The root `Caddyfile` contains all three sites and is mounted writable for browser
editing. No editor overlay or file concatenation is needed.

Validate Compose without printing resolved secrets:

```bash
dc config --quiet
```

Validate the Caddy configuration in a temporary container, without starting a web
server or dependencies:

```bash
dc build caddy
dc run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

The deployment target below builds the app, migration and Caddy images before stopping
the existing app.

The Dockerfile follows the reference project's dependency/build/migration/runtime
stages. Node is available for build tooling; production runs Bun as a non-root
user. Native dependencies are installed in the target Linux architecture.

## 7. Start the production stack

For a **new, empty installation**:

```bash
sudo make deploy
dc ps -a
dc logs --tail=100 app caddy
```

The deployment command must finish successfully; its temporary migration container
is removed after completion. PostgreSQL, RustFS and the app must
be healthy. Caddy starts after the app is healthy and requests certificates for
all three hostnames. Initial certificate issuance can take additional time.

The app's health check uses Better Auth's existing `/api/auth/ok` endpoint; it is
an HTTP liveness check, not a complete database/storage/realtime acceptance test.

The storage hostname is also a Docker network alias for Caddy. Server-side S3
requests therefore reach Caddy directly over HTTPS, while browsers resolve the
same hostname to the public VM IP. This keeps signed URLs valid and avoids NAT
loopback. Don't replace `S3_ENDPOINT` with `rustfs` or rewrite signed URL hosts.
On first use, the app creates the bucket if it doesn't exist.

For an **existing database**, stop here until you have backed up and planned the
restore. These production volumes are separate from the local development stack.
Move both PostgreSQL and stored objects; copying only the database leaves broken
media references. Preserve object keys and the bucket name. Restore a matching
database backup first, then run the pending migrations before starting the app.

### RustFS exits with permission denied

RustFS runs as UID/GID `10001:10001`. The `rustfs-init` service assigns ownership
of the existing `rustfs_data` volume before RustFS starts; it does not delete data.
The mount stays at `/data/rustfs0` to preserve existing object paths. Large volumes
can take longer to initialize because ownership is applied recursively.

For an older Compose file without this initialization, repair the volume once:

```bash
dc stop rustfs
dc run --rm --no-deps --user 0:0 --entrypoint chown rustfs -R 10001:10001 /data/rustfs0
dc up -d --wait --wait-timeout 120 rustfs
```

If it still fails, inspect `dc logs --tail=100 rustfs`; the generic permission error
does not identify which path failed. Do not delete volumes or run RustFS permanently
as root to bypass it. Resume `sudo make deploy` only after storage is healthy.

## 8. Validate from your Mac and share

Replace the example app hostname:

```bash
curl -f https://realm-forge-example.duckdns.org/api/auth/ok
```

Then use a browser yourself:

1. Open the app over HTTPS and create your account. Check the owner's Resend
   verification email and its HTTPS link.
2. Sign in, refresh a protected page, sign out, sign in again and test password
   reset. Confirm email links use the public app hostname.
3. Upload an image and audio file. Confirm both load from the HTTPS storage
   hostname with no certificate, mixed-content or signature errors.
4. Use two accounts in separate browser profiles to join a session. Check token
   movement, fog permissions, presence and shared audio.
5. Check DevTools Network: `/api/trpc/ws` should upgrade successfully. Disconnect
   and reconnect a client and confirm state recovers.
6. Reboot the VM, wait for Docker to recover, and repeat login and media playback.

Share **only the app URL** with players. They need no RustDesk or SSH access.
Caddy handles WebSockets without manual Upgrade header configuration. Its default
streaming behavior supports the existing streaming responses. See
[Caddy reverse proxy documentation](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).

## 9. Back up before updates and regularly

Run from the project directory. This briefly stops writes while taking a matching
database/object backup. The snapshot stays on the VM until you copy it elsewhere.

```bash
backup_dir="backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_dir"
chmod 700 backups "$backup_dir"
dc stop app rustfs
```

Dump PostgreSQL, including its migration ledger, and copy the stopped RustFS data:

```bash
dc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$backup_dir/database.dump"
dc cp rustfs:/data/rustfs0 "$backup_dir/rustfs0"
cp .env "$backup_dir/env.production"
cp Caddyfile "$backup_dir/Caddyfile"
chmod 600 "$backup_dir/database.dump" "$backup_dir/env.production" "$backup_dir/Caddyfile"
dc start rustfs app
```

Restore the saved Caddyfile to the project root when recovering the installation.
It includes browser edits; keep inline secrets out of it and use environment
placeholders for credentials.

If a backup command fails, restart services with `dc start rustfs app`, investigate,
and do not treat the incomplete directory as a valid backup. Copy successful
backups off the VM and protect them: they contain secrets and user data.

Validate a restore on a **separate disposable VM/Compose project** before relying
on backups. On an empty PostgreSQL database, restore with `pg_restore` using
`--no-owner --no-acl`; restore RustFS's complete data directory into its empty
volume while RustFS is stopped, preserving ownership for UID/GID 10001. Use the
saved bucket name, credentials and auth secret. Start storage, run any pending
migrations, then validate login and media. Never overwrite live volumes to test.

Caddy's certificates are persisted in named volumes. They can be issued again
after a total restore, subject to CA rate limits. Single-disk RustFS has no
redundancy; keep off-machine backups. See
[RustFS's single-node limitations](https://docs.rustfs.com/en/installation/container).

## 10. Publish subsequent changes

Take the backup above first. Browser edits modify the tracked root `Caddyfile`;
review and commit or copy them back to your source checkout before pulling or
syncing changes, so they are not overwritten. Then pull the desired reviewed commit:

```bash
git pull --ff-only
sudo make deploy
```

The target validates Compose, builds before downtime, stops the old app, starts
and waits for PostgreSQL and RustFS, runs migrations, and starts the new app and
Caddy. It never seeds. A failure stops the remaining steps; if migration or app
startup fails, leave the app stopped, inspect the error, and fix it before retrying.
Do not blindly start the old image against a partially migrated database.

Recreating Caddy picks up its environment and a replaced bind-mounted Caddyfile.
This briefly reconnects any active proxy connections.

Check `dc ps -a`, logs, login, media and a two-account session again. A hostname
change requires rebuilding the app because the client auth URL is baked in.
Certificate/hostname changes also require matching DNS and Caddy environment.

Database migrations are not automatically reversible. Rolling back the image
alone may be unsafe after a schema change; restore the matching backup when
necessary, accepting loss of writes after that snapshot.

For routine app changes, leave PostgreSQL and RustFS running. Upgrade their images
separately with backups and version-specific instructions. In particular, do not
point PostgreSQL 18 at this PostgreSQL 17 data directory.

Never run `dc down -v` or `docker volume prune` on this installation: they can
delete the database, media and certificates. `dc stop` preserves them.
