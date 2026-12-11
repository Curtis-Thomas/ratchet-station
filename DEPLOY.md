# Deploying the frontier

The project site deploys itself to GitHub Pages from `main`. This guide covers the **live frontier**: one small Hetzner Cloud server running Caddy and the station container. The server exists only for the game: no other services, no other data.

## 1. Create the server (once)

1. In Hetzner Cloud, create a server: Shared Resources **CPX02** (1 vCPU, 1 GB; the station is capped at 0.75 CPU and 256 MB, and you can resize later), Ubuntu 24.04, public IPv4 + IPv6, **your admin SSH key**, no volumes, no backups (the server is disposable: code is in git and flags rotate on every deploy). Paste the cloud config below. Name it `ratchet-frontier`.
2. Attach a **Hetzner Cloud Firewall**. It runs outside the server, so Docker cannot bypass it:
   - inbound TCP **22** from your own IP only;
   - inbound TCP **80** and **443** from anywhere (80 is only for Let's Encrypt and redirects);
   - nothing else. Outbound stays open for updates, image pulls and certificates; the station container's own outbound access is blocked inside Docker.
3. Point DNS at the server: an `A` (and `AAAA`) record for the frontier hostname, for example `frontier.ratchetstation.dev`.

Cloud config (replace the key with your admin public key):

```yaml
#cloud-config
package_update: true
package_upgrade: true
packages: [docker.io, docker-buildx, docker-compose-v2, git, unattended-upgrades]
users:
  - default
  - name: ratchet
    shell: /bin/bash
    lock_passwd: true
    ssh_authorized_keys:
      - ssh-ed25519 AAAA... ratchet-admin
ssh_pwauth: false
swap:
  filename: /swapfile
  size: 2G
runcmd:
  - usermod -aG docker ratchet
  - systemctl enable --now docker
  - systemctl enable --now unattended-upgrades
```

It does what step 2 would otherwise do by hand. Wait about three minutes after boot, then `ssh ratchet@<server-ip>` and `docker ps` (an empty table means it's ready).

## 2. Prepare the host (only without the cloud config)

```bash
ssh root@<server-ip>
apt-get update && apt-get -y upgrade
apt-get install -y unattended-upgrades docker.io docker-buildx docker-compose-v2 git
dpkg-reconfigure -plow unattended-upgrades
# SSH: keys only
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart ssh
adduser --disabled-password --gecos "" ratchet && usermod -aG docker ratchet
install -d -o ratchet -g ratchet -m 700 /home/ratchet/.ssh
cp ~/.ssh/authorized_keys /home/ratchet/.ssh/ && chown ratchet:ratchet /home/ratchet/.ssh/authorized_keys
```

Everything in step 3 runs as `ratchet`.

## 3. Deploy a version

```bash
git clone https://github.com/Curtis-Thomas/ratchet-station.git && cd ratchet-station
git checkout v1                                  # the version tag going live
FRONTIER_DOMAIN=frontier.ratchetstation.dev deploy/new-flags.sh
docker compose -f deploy/docker-compose.yml up -d --build
deploy/verify.sh
```

`new-flags.sh` prints the SHA-256 of each new flag. Publish those hashes in the release notes for the version (the site's deploy record) so anyone can check a claimed flag. **Never publish or paste the flags themselves**, and never copy `deploy/.env` off the server.

## Monitoring for /today (once, and after `deploy/report.py` changes)

The maintainer's laptop has a separate, read-only `ratchet-monitor` key. On the host it is forced to run one script, `deploy/report.py` installed as `/usr/local/bin/ratchet-report`: no shell, no forwarding, no arguments. The report covers host health, the containers, unexpected processes in the station, 24 hours of traffic, SSH logins, public ports, and changes to watched system files since a baseline. It never reads `deploy/.env`.

```bash
# on the host, from the checkout (as root or with sudo)
sudo deploy/install-monitor.sh "ssh-ed25519 AAAA... ratchet-monitor"
```

Then `ssh ratchet-monitor` from the laptop prints the JSON report, and `/today` includes it. After a change you made on purpose to a watched file (users, sudoers, SSH config, cron, systemd units), accept it with `sudo ratchet-report --rebaseline`.

## 4. Ship the next version

After a patch is tagged:

```bash
git fetch --tags && git checkout v2
FRONTIER_DOMAIN=frontier.ratchetstation.dev deploy/new-flags.sh   # always rotate
docker compose -f deploy/docker-compose.yml up -d --build
deploy/verify.sh
```

## Resets

The station exits every `RESET_MINUTES` (180 by default) and Docker restarts it from a clean seed. That wipes registered visitors and sessions. Flags and the PIN only change on a new deploy.

## If something goes wrong

- **Containment problem reported** (container escape, outbound traffic, host access): `docker compose -f deploy/docker-compose.yml down` first, investigate second. Announce the downtime on the site.
- **Station unhealthy:** `docker compose -f deploy/docker-compose.yml logs station --tail 100`.
