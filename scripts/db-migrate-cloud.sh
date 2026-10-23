#!/bin/sh
# Run drizzle-kit migrate against the Neon database using the URLs in
# .env.vercel. Local .env / dev database are not touched.
# Usage: bun run db:migrate:cloud
set -eu

FILE=".env.vercel"
if [ ! -f "$FILE" ]; then
  echo "Missing $FILE - copy .env.vercel.example and fill in your credentials first." >&2
  exit 1
fi

# Extract NAME="value" / NAME='value' / NAME=value, tolerating spaces and CRLF.
get() {
  sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" "$FILE" \
    | tail -1 \
    | sed -e 's/\r$//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

DATABASE_URL="$(get DATABASE_URL)"
DATABASE_URL_UNPOOLED="$(get DATABASE_URL_UNPOOLED)"

if [ -z "$DATABASE_URL_UNPOOLED" ]; then
  echo "DATABASE_URL_UNPOOLED not found in $FILE (direct Neon endpoint, no 'pooler-' in the hostname)." >&2
  exit 1
fi

# Mask credentials for display: keep scheme and host, drop user:password.
masked="${DATABASE_URL_UNPOOLED%%://*}://***@${DATABASE_URL_UNPOOLED#*@}"
echo "Migrating against: $masked"
DATABASE_URL="$DATABASE_URL" DATABASE_URL_UNPOOLED="$DATABASE_URL_UNPOOLED" \
  bun run db:migrate
