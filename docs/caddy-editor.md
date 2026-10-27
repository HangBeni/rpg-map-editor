# Edit the remote Caddyfile in a browser

This adds the pinned [caddyfile-editor plugin](https://github.com/Complexicon/caddyfile-editor)
to the project's existing Caddy 2.11.4 image. It uses a third HTTPS hostname and
the username `admin` with a separate password. Microsoft SSO is not configured
in this project; it can replace the password gate later.

The editor controls the entire proxy configuration. Give its password only to
server administrators. HTTPS encrypts the connection; `basic_auth` restricts
access to every editor endpoint. Caddy's admin API port 2019 stays unpublished.
The route also rejects POST requests whose browser Origin is a different site,
preventing another website from applying changes with cached Basic credentials.

**Known upstream limitation:** the plugin writes the file before loading the
configuration and ignores file-write errors. Its syntax check does not guarantee
the new configuration will load. A failed apply can leave an unusable startup
file, and removing the editor or its access rules can lock you out. Keep an SSH
recovery path and download a backup before changes. This integration does not
fix the plugin's save handling. See the pinned
[implementation](https://github.com/Complexicon/caddyfile-editor/blob/2179a6e5515c6c82e3565a853a57de4f943f28bb/plugin.go).

Run the following commands yourself on the production VM, from the project
directory. Run each command separately. The app, database and RustFS should
already be running. No app rebuild or migration is needed for this setup.

## 1. Back up the existing proxy

Before transferring these project changes, record a backup in the same shell:

```bash
umask 077
editor_backup="backups/caddy-before-editor-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$editor_backup"
cp Caddyfile docker-compose.prod.yml Makefile .env "$editor_backup/"
sudo docker inspect --format '{{.Image}}' "$(sudo docker compose --env-file .env -f docker-compose.prod.yml ps -q caddy)" > "$editor_backup/image-id.txt"
sudo docker image tag "$(cat "$editor_backup/image-id.txt")" rpg-map-editor-caddy:before-editor
printf 'Keep this backup path: %s\n' "$editor_backup"
```

If an editor is already installed, use the two-file Compose prefix from step 5
to identify the container, and also copy `caddy/Caddyfile` into the backup.
Do not continue if the backup or image tag fails.

Transfer the project changes using your existing Git or rsync workflow.
Keep the VM's `.env` and `backups/` excluded. For rsync, also add
`--exclude=/caddy/Caddyfile` so future syncs preserve browser edits, including
when using `--delete`. Do not run rsync through `sudo ssh`.

## 2. Choose a third public hostname

Create another DuckDNS hostname or DNS A record pointing to the same VM, for
example `realm-forge-admin-example.duckdns.org`. It must differ from `APP_DOMAIN`
and `S3_DOMAIN`. Existing TCP 80/443 ingress rules are sufficient; no new public
port is needed. Remove an incorrect AAAA record if IPv6 is not configured.

On your Mac, check that it resolves to the VM's public IP:

```bash
dig +short A realm-forge-admin-example.duckdns.org
```

## 3. Set the editor credentials

On the VM, generate a password hash interactively using the existing stock image:

```bash
sudo docker compose --env-file .env -f docker-compose.prod.yml run --rm --no-deps caddy caddy hash-password
```

Enter a new password at the prompt and save it in your password manager. This
command does not start a proxy. Edit `.env` and add these values:

```dotenv
CADDY_EDITOR_DOMAIN=realm-forge-admin-example.duckdns.org
CADDY_EDITOR_PASSWORD_HASH='$2a$14$PASTE_THE_COMPLETE_GENERATED_HASH_HERE'
```

Use single quotes around the complete hash so Compose preserves `$` characters.
Keep `.env` private (`chmod 600 .env`). Do not reuse an app password or commit
the hash. The editor username is `admin`.

## 4. Create the persistent, editable Caddyfile

Only on first installation:

```bash
test ! -e caddy/Caddyfile && (umask 077; { cat Caddyfile; printf '\n'; cat caddy/editor.caddyfile; } > caddy/Caddyfile)
```

If the file already exists, stop and inspect it; do not overwrite live browser
edits. Start from the VM's current Caddyfile so any existing proxy rules survive.

`caddy/Caddyfile` is the complete production configuration, including the app,
storage and editor sites. It is ignored by Git and excluded from image builds.
The overlay mounts it writable at `/etc/caddy/Caddyfile`. The original tracked
`Caddyfile` remains the configuration used when the editor is disabled.

The presence of `caddy/Caddyfile` enables the overlay for both `make deploy` and
`make deploy-caddy`. Missing editor environment variables then fail deployment
instead of opening an unprotected editor.

## 5. Build, inspect and validate before replacement

Use this alias for all production Compose commands while the editor is enabled:

```bash
alias dc='sudo docker compose --env-file .env -f docker-compose.prod.yml -f docker-compose.caddy-editor.yml'
```

Check the merged configuration without printing secrets, then build the image:

```bash
dc config --quiet
dc build caddy
dc run --rm --no-deps caddy caddy version
dc run --rm --no-deps caddy caddy list-modules --packages
dc run --rm --no-deps caddy sh -c 'test -r /etc/caddy/Caddyfile && test -w /etc/caddy/Caddyfile'
dc run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

Confirm Caddy is version 2.11.4 and the modules include
`http.handlers.caddyfile_editor`. All commands must succeed before proceeding.
If permissions fail, inspect the container user and file ownership; do not make
the configuration world-writable. These commands do not start a web server.

## 6. Replace only Caddy

Keep SSH open. This target builds and validates again before replacing Caddy:

```bash
sudo make deploy-caddy
dc ps caddy
dc logs --tail=100 caddy
```

The replacement briefly interrupts proxy connections. It leaves the app,
database, media and certificate volumes in place. Look for
`using specified config file as write destination` with
`/etc/caddy/Caddyfile`. A cache fallback means changes might not survive restart.

Future full app deployments still use `sudo make deploy`. The Makefile detects
the runtime file, retains the overlay and builds the custom Caddy image. For
Caddy-only updates, use `sudo make deploy-caddy`.

## 7. Validate access and persistence manually

Substitute your actual editor hostname. From your Mac, requests without a
password must return `401` and must not return configuration content:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://realm-forge-admin-example.duckdns.org/
curl -sS -o /dev/null -w '%{http_code}\n' https://realm-forge-admin-example.duckdns.org/last
curl -sS -o /dev/null -w '%{http_code}\n' -X POST --data '' https://realm-forge-admin-example.duckdns.org/adapt
curl -sS -o /dev/null -w '%{http_code}\n' -X POST --data '' https://realm-forge-admin-example.duckdns.org/install
```

Check the cross-site write guard with valid credentials; `curl` prompts for the
password. This must return `403` without applying anything:

```bash
curl -u admin -sS -o /dev/null -w '%{http_code}\n' -H 'Origin: https://untrusted.example' --data '' https://realm-forge-admin-example.duckdns.org/install
```

Then check in your browser:

1. Open the editor HTTPS hostname in a private window. Confirm a valid
   certificate and a password prompt. Incorrect credentials must fail.
2. Sign in as `admin`. Confirm the editor shows all three sites. Download the
   current configuration before editing.
3. Add a harmless comment, apply it, and confirm that exact comment appears in
   `caddy/Caddyfile` on the VM. A successful UI message alone is insufficient
   because upstream ignores file-write errors.
4. During a maintenance window, run `dc restart caddy`, reopen the editor and
   confirm the comment survives. Confirm the app login and stored media work.
5. Try an invalid edit in the editor's validation view without installing it.
   It must show an error. Keep the working backup for errors that only occur
   during loading.

## 8. Routine edits and later SSO

Browser edits save the complete main Caddyfile. They do not edit `.env`, Compose,
or separately imported files. Download a backup before each meaningful change.
Keep the editor site and its authentication inside the explicit `route` so
every path, including `/last`, `/adapt` and `/install`, stays protected.
Keep the cross-origin POST guard as well.

To change a hostname variable or password in `.env`, run `sudo make deploy-caddy`
so Caddy receives the new environment. New runtime proxy rules need reconciliation
with the tracked `Caddyfile` if you want them available in a fresh installation;
do not copy secret values into Git.

To add Microsoft SSO later, extend `Dockerfile.caddy` with a pinned
`caddy-security` module, pass its required environment to Caddy, then add your
provider, portal and administrator-only policy to the runtime Caddyfile. Replace
`basic_auth` with that policy only after checking its roles and cookie scope.
The current build does not understand `security` or `authorize` directives.

## 9. Recovery

If a browser edit breaks startup or access, use SSH. Set `editor_backup` to the
backup directory recorded in step 1. To return to the pre-editor configuration
and image without touching application services or volumes:

```bash
dc stop caddy
cp caddy/Caddyfile "$editor_backup/Caddyfile.failed"
cp "$editor_backup/Caddyfile" Caddyfile
mv caddy/Caddyfile "$editor_backup/Caddyfile.disabled"
sudo docker image tag rpg-map-editor-caddy:before-editor caddy:2.11.4-alpine
sudo docker compose --env-file .env -f docker-compose.prod.yml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo docker compose --env-file .env -f docker-compose.prod.yml up -d --no-deps --no-build --pull never --force-recreate caddy
alias dc='sudo docker compose --env-file .env -f docker-compose.prod.yml'
dc logs --tail=100 caddy
```

For an existing editor installation, restore its saved runtime file and custom
image instead; the pre-editor rollback above assumes the original stock image.
No database, RustFS or certificate volume needs deletion.
