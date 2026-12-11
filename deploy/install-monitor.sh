#!/usr/bin/env bash
# Installs the read-only /today monitor on the frontier host. Run as root, from
# the repository checkout, once (and again after deploy/report.py changes):
#
#   sudo deploy/install-monitor.sh "ssh-ed25519 AAAA... ratchet-monitor"
#
# The monitor key can run exactly one command, `sudo -n ratchet-report`, with no
# terminal, forwarding or arguments, whatever the client asks for.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo "run as root" >&2; exit 1; fi
KEY="${1:-}"
case "$KEY" in
  ssh-ed25519\ *) ;;
  *) echo "usage: $0 \"ssh-ed25519 AAAA... ratchet-monitor\"" >&2; exit 2 ;;
esac
HERE="$(cd "$(dirname "$0")" && pwd)"

python3 -I "$HERE/report.py" --selftest
install -o root -g root -m 0755 "$HERE/report.py" /usr/local/bin/ratchet-report

id monitor >/dev/null 2>&1 || adduser --system --group --shell /bin/sh --home /home/monitor monitor
install -d -o monitor -g monitor -m 0700 /home/monitor/.ssh
printf 'restrict,command="sudo -n /usr/local/bin/ratchet-report" %s\n' "$KEY" > /home/monitor/.ssh/authorized_keys
chown monitor:monitor /home/monitor/.ssh/authorized_keys
chmod 0600 /home/monitor/.ssh/authorized_keys

# Exactly this command, with no arguments ("" forbids any).
echo 'monitor ALL=(root) NOPASSWD: /usr/local/bin/ratchet-report ""' > /etc/sudoers.d/ratchet-monitor
chmod 0440 /etc/sudoers.d/ratchet-monitor
visudo -cf /etc/sudoers.d/ratchet-monitor

# The monitor user may only log in with its key.
cat > /etc/ssh/sshd_config.d/60-ratchet-monitor.conf <<'CONF'
Match User monitor
  PasswordAuthentication no
  KbdInteractiveAuthentication no
  AllowTcpForwarding no
  X11Forwarding no
  PermitTTY no
CONF
sshd -t && systemctl reload ssh

# Accept the current state (including the files just written) as the baseline.
/usr/local/bin/ratchet-report --rebaseline
echo "monitor installed. From the laptop: ssh ratchet-monitor"
