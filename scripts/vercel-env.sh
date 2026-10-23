#!/bin/sh
# Upsert every variable from .env.vercel into Vercel (all environments).
# Usage: bun vercel:env
set -eu

FILE=".env.vercel"
if [ ! -f "$FILE" ]; then
  echo "Missing $FILE - copy .env.vercel.example and fill in your credentials first." >&2
  exit 1
fi
if ! command -v bun >/dev/null 2>&1; then
  echo "Bun not found; the Vercel CLI is run through bun (bun x vercel)." >&2
  exit 1
fi
# Run the Vercel CLI through bun so no global install is needed.
vercel() { bun x --y vercel "$@"; }

count=0
while IFS= read -r line; do
  case "$line" in
    ''|\#*) continue ;;
  esac
  name="${line%%=*}"
  value="${line#*=}"
  value="${value%\"}"
  value="${value#\"}"
  # Replace any existing value so re-runs are idempotent.
  # Comma-separated positional targets every environment.
  vercel env rm "$name" production,preview,development --yes >/dev/null 2>&1 || true
  # Hide secrets in the Vercel dashboard; VITE_* build-time vars stay visible.
  case "$name" in
    VITE_*) vercel env add "$name" production,preview,development --value "$value" --yes ;;
    *) vercel env add "$name" production,preview,development --value "$value" --sensitive --yes ;;
  esac
  count=$((count + 1))
done < "$FILE"

echo "Synced $count variables to Vercel (all environments)."
