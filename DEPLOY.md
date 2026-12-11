# Deploying the frontier

The project site deploys itself to GitHub Pages from `main`. This guide covers the **live frontier**: one small Hetzner Cloud server running Caddy and the station container. The server exists only for the game: no other services, no other data.

## 1. Create the server (once)

1. In Hetzner Cloud, create a server: **CX22** (or the smallest current x86 plan), Ubuntu 24.04 LTS, your SSH key, IPv4 + IPv6.
2. Attach a **Hetzner Cloud Firewall**. It runs outside the server, so Docker cannot bypass it:
   - inbound TCP **22** from your own IP only;
   - inbound TCP **80** and **443** from anywhere (80 is only for Let's Encrypt and redirects);
   - nothing else.
3. Point DNS at the server: an `A` (and `AAAA`) record for the frontier hostname, for example `frontier.ratchetstation.dev`.

## 2. Prepare the host (once)

```bash
ssh root@<server-ip>
apt-get update && apt-get -y upgrade
apt-get install -y unattended-upgrades docker.io docker-compose-v2 git
dpkg-reconfigure -plow unattended-upgrades
# SSH: keys only
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart ssh
adduser --disabled-password --gecos "" ratchet && usermod -aG docker ratchet
```

Everything below runs as `ratchet`.

## 3. Deploy a version

```bash
git clone https://github.com/Curtis-Thomas/ratchet-station.git && cd ratchet-station
git checkout v1                                  # the version tag going live
FRONTIER_DOMAIN=frontier.ratchetstation.dev deploy/new-flags.sh
docker compose -f deploy/docker-compose.yml up -d --build
deploy/verify.sh
```

`new-flags.sh` prints the SHA-256 of each new flag. Publish those hashes in the release notes for the version (the site's deploy record) so anyone can check a claimed flag. **Never publish or paste the flags themselves**, and never copy `deploy/.env` off the server.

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
