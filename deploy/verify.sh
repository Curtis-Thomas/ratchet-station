#!/bin/sh
# Post-deploy checks for the frontier. Run on the host after `docker compose up -d`.
# It never prints a flag.
set -eu
cd "$(dirname "$0")"
. ./.env
fail=0
check() { if eval "$2"; then echo "ok    $1"; else echo "FAIL  $1"; fail=1; fi; }

base="https://$FRONTIER_DOMAIN"
check "station answers over HTTPS" "curl -fsS '$base/healthz' >/dev/null"

live=$(curl -fsS "$base/api/version")
for key in a01 a05 a07; do
  var=$(echo "FLAG_$key" | tr a-z A-Z)
  eval "value=\$$var"
  want=$(printf '%s' "$value" | sha256sum | cut -d' ' -f1)
  check "live $key hash matches deploy/.env" "echo '$live' | grep -q '$want'"
done

check "security headers present" "curl -fsSI '$base/' | grep -qi 'content-security-policy'"
check "station container has no outbound network" \
  "! docker compose exec -T station node -e \"fetch('https://example.com',{signal:AbortSignal.timeout(3000)}).then(()=>process.exit(0)).catch(()=>process.exit(1))\""
check "station root filesystem is read-only" \
  "! docker compose exec -T station sh -c 'touch /app/x' 2>/dev/null"
check "station runs as non-root" "[ \"\$(docker compose exec -T station id -u)\" != 0 ]"

[ "$fail" = 0 ] && echo "All checks passed." || { echo "Some checks failed."; exit 1; }
