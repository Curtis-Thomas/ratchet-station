#!/bin/sh
# Generates fresh flags and a bridge PIN into deploy/.env, then prints the
# SHA-256 of each flag for the public deploy record. Run on the frontier host.
# Usage: FRONTIER_DOMAIN=frontier.example.com ./new-flags.sh
set -eu
cd "$(dirname "$0")"
: "${FRONTIER_DOMAIN:?set FRONTIER_DOMAIN}"

flag() {
  printf 'RATCHET{%s}' "$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)"
}
pin() {
  # Rejection sampling: 60000 is the largest multiple of 10000 below 65536.
  while :; do
    n=$(od -An -N2 -tu2 /dev/urandom | tr -d ' ')
    if [ "$n" -lt 60000 ]; then
      printf '%04d' $((n % 10000))
      return
    fi
  done
}

umask 077
{
  echo "FRONTIER_DOMAIN=$FRONTIER_DOMAIN"
  echo "FLAG_A01=$(flag)"
  echo "FLAG_A04=$(flag)"
  echo "FLAG_A05=$(flag)"
  echo "FLAG_A07=$(flag)"
  echo "COMMANDER_PIN=$(pin)"
} > .env
chmod 600 .env

echo "Wrote deploy/.env (mode 600). Public deploy record:"
for name in FLAG_A01 FLAG_A04 FLAG_A05 FLAG_A07; do
  value=$(grep "^$name=" .env | cut -d= -f2-)
  printf '  %s sha256 %s\n' "$name" "$(printf '%s' "$value" | sha256sum | cut -d' ' -f1)"
done
