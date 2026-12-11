#!/usr/bin/env python3
"""Read-only health and intrusion report for the Ratchet Station frontier host.

Installed as /usr/local/bin/ratchet-report (root-owned). The `monitor` user's
SSH key is forced to run `sudo -n /usr/local/bin/ratchet-report` and nothing
else, and sudoers allows exactly that command with no arguments. /today calls
it over SSH and gets one JSON object back.

It never reads deploy/.env and never prints flags or the PIN. Player-supplied
text (request paths) is truncated and must be treated as data by readers.

  ratchet-report               the report (what the monitor key runs)
  ratchet-report --rebaseline  as root: accept the current watched files as the baseline
  ratchet-report --selftest    parse the built-in fixtures (used in CI)
"""

import collections
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

BASELINE = "/var/lib/ratchet-report/baseline.json"
WATCHED_FILES = [
    "/etc/passwd",
    "/etc/group",
    "/etc/shadow",
    "/etc/sudoers",
    "/etc/crontab",
    "/etc/ssh/sshd_config",
    "/root/.ssh/authorized_keys",
    "/home/ratchet/.ssh/authorized_keys",
    "/home/monitor/.ssh/authorized_keys",
    "/usr/local/bin/ratchet-report",
]
WATCHED_DIRS = [
    "/etc/sudoers.d",
    "/etc/ssh/sshd_config.d",
    "/etc/cron.d",
    "/etc/systemd/system",
    "/var/spool/cron/crontabs",
]
# DHCP (68) and DHCPv6 (546) are the host's own network clients.
EXPECTED_PUBLIC_PORTS = {"tcp": {22, 80, 443}, "udp": {68, 443, 546}}
EXPECTED_SSH_USERS = {"root", "ratchet", "monitor"}
EXPECTED_STATION_PROC = re.compile(r"(^|/)(dumb-init|node)(\s|$)")
WINDOW = "24h"
MAX_TEXT = 120


def run(cmd, timeout=30):
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout).strip().splitlines()
        raise RuntimeError(detail[-1] if detail else f"exit {result.returncode}")
    return result.stdout + result.stderr


def safe(fn, *args):
    try:
        return fn(*args)
    except Exception as error:  # report the failure, keep the rest of the report
        return {"error": str(error)[:200]}


def clip(text, limit=MAX_TEXT):
    text = str(text)
    return text if len(text) <= limit else text[:limit] + "..."


# ---------- pure parsers (covered by --selftest) ----------

SSH_ACCEPTED = re.compile(
    r"Accepted (\S+) for (\S+) from (\S+) port \d+ ssh2(?:: (\S+) (\S+))?"
)
SSH_FAILED = re.compile(
    r"(?:Failed \S+ for (?:invalid user )?(\S+) from (\S+)|Invalid user (\S+) from (\S+)|"
    r"Connection closed by (?:authenticating|invalid) user (\S+) (\S+))"
)


def parse_ssh(text):
    accepted = collections.Counter()
    failed_ips = collections.Counter()
    failed_users = collections.Counter()
    for line in text.splitlines():
        match = SSH_ACCEPTED.search(line)
        if match:
            method, user, ip, keytype, fingerprint = match.groups()
            accepted[(method, user, ip, fingerprint or "")] += 1
            continue
        match = SSH_FAILED.search(line)
        if match:
            groups = [g for g in match.groups() if g]
            user, ip = (groups + ["?", "?"])[:2]
            failed_users[clip(user, 32)] += 1
            failed_ips[ip] += 1
    logins = [
        {"method": m, "user": u, "ip": ip, "fingerprint": fp, "count": n}
        for (m, u, ip, fp), n in accepted.most_common()
    ]
    alerts = []
    for login in logins:
        if login["method"] != "publickey":
            alerts.append(f"ssh: {login['method']} login accepted for {login['user']} from {login['ip']}")
        if login["user"] not in EXPECTED_SSH_USERS:
            alerts.append(f"ssh: login as unexpected user {login['user']} from {login['ip']}")
    return {
        "acceptedLogins": logins,
        "failedAttempts": sum(failed_ips.values()),
        "failedSourceIps": len(failed_ips),
        "topFailedUsers": failed_users.most_common(5),
        "alerts": alerts,
    }


def parse_caddy(text):
    requests = 0
    ips = collections.Counter()
    paths = collections.Counter()
    statuses = collections.Counter()
    hours = collections.Counter()
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        request = entry.get("request")
        if not isinstance(request, dict) or "status" not in entry:
            continue
        requests += 1
        ips[request.get("remote_ip", "?")] += 1
        path = str(request.get("uri", "")).split("?", 1)[0]
        paths[clip(path, 60)] += 1
        status = int(entry.get("status", 0))
        statuses[f"{status // 100}xx"] += 1
        if status == 429:
            statuses["429"] += 1
        ts = entry.get("ts")
        if isinstance(ts, (int, float)):
            hours[datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%H:00")] += 1
    return {
        "requests": requests,
        "uniqueIps": len(ips),
        "byStatus": dict(statuses),
        "topPaths": paths.most_common(10),
        "topIps": ips.most_common(5),
        "peakHour": hours.most_common(1)[0] if hours else None,
    }


def parse_ss(text):
    public = set()
    for line in text.splitlines():
        parts = line.split()
        if len(parts) < 5:
            continue
        proto = parts[0]
        local = parts[4]
        host, _, port = local.rpartition(":")
        if not port.isdigit():
            continue
        host = host.strip("[]")
        if host.startswith("127.") or host == "::1" or "%lo" in host:
            continue
        public.add(f"{proto}/{port}")
    unexpected = sorted(
        p for p in public
        if int(p.split("/")[1]) not in EXPECTED_PUBLIC_PORTS.get(p.split("/")[0], set())
    )
    return {
        "publicPorts": sorted(public),
        "unexpected": unexpected,
        "alerts": [f"ports: unexpected public port {p}" for p in unexpected],
    }


def parse_top(text):
    procs = []
    for line in text.splitlines()[1:]:
        parts = line.split(None, 7)
        if len(parts) == 8:
            procs.append(parts[7])
    unexpected = [clip(p) for p in procs if not EXPECTED_STATION_PROC.search(p.split()[0] if p else "")]
    return {
        "count": len(procs),
        "unexpected": unexpected,
        "alerts": [f"station: unexpected process {p}" for p in unexpected],
    }


# ---------- collectors ----------


def system():
    with open("/proc/uptime") as f:
        uptime = float(f.read().split()[0])
    mem = {}
    with open("/proc/meminfo") as f:
        for line in f:
            key, value = line.split(":", 1)
            mem[key] = int(value.split()[0]) * 1024
    disk = shutil.disk_usage("/")
    disk_pct = round(disk.used / disk.total * 100, 1)
    report = {
        "uptimeHours": round(uptime / 3600, 1),
        "load": [round(x, 2) for x in os.getloadavg()],
        "memUsedPct": round((1 - mem["MemAvailable"] / mem["MemTotal"]) * 100, 1),
        "swapUsedMb": round((mem.get("SwapTotal", 0) - mem.get("SwapFree", 0)) / 2**20),
        "diskUsedPct": disk_pct,
        "rebootRequired": os.path.exists("/var/run/reboot-required"),
        "alerts": [],
    }
    if disk_pct > 85:
        report["alerts"].append(f"host: disk {disk_pct}% full")
    return report


def container_id(service):
    out = run(["docker", "ps", "-aq", "--filter", f"label=com.docker.compose.service={service}"])
    ids = out.split()
    return ids[0] if ids else None


def containers():
    result = {"alerts": []}
    for service in ("station", "proxy"):
        cid = container_id(service)
        if not cid:
            result[service] = {"state": "missing"}
            result["alerts"].append(f"containers: {service} container missing")
            continue
        info = json.loads(run(["docker", "inspect", cid]))[0]
        state = info["State"]
        health = (state.get("Health") or {}).get("Status")
        result[service] = {
            "state": state.get("Status"),
            "health": health,
            "restarts": info.get("RestartCount", 0),
            "startedAt": state.get("StartedAt", "")[:19],
            "image": info.get("Image", "")[:19],
        }
        if state.get("Status") != "running":
            result["alerts"].append(f"containers: {service} is {state.get('Status')}")
        elif health and health != "healthy":
            result["alerts"].append(f"containers: {service} is {health}")
    return result


def station_processes():
    cid = container_id("station")
    if not cid:
        return {"error": "station container missing"}
    return parse_top(run(["docker", "top", cid]))


def station_logs():
    cid = container_id("station")
    if not cid:
        return {"error": "station container missing"}
    text = run(["docker", "logs", "--since", WINDOW, cid])
    lines = text.splitlines()
    errors = [line for line in lines if "Error" in line and not line.startswith("    at ")]
    return {
        "lines": len(lines),
        "starts": sum("listening on" in line for line in lines),
        "resets": sum("Scheduled reset." in line for line in lines),
        "errorLines": len(errors),
        "lastErrors": [clip(line, 200) for line in errors[-5:]],
    }


def traffic():
    cid = container_id("proxy")
    if not cid:
        return {"error": "proxy container missing"}
    return parse_caddy(run(["docker", "logs", "--since", WINDOW, cid]))


def ssh():
    text = run(
        ["journalctl", "-u", "ssh", "-u", "sshd", "--since", "24 hours ago", "-o", "cat", "--no-pager"]
    )
    return parse_ssh(text)


def ports():
    return parse_ss(run(["ss", "-Hlntu"]))


def hash_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def snapshot():
    files = {}
    paths = list(WATCHED_FILES)
    for directory in WATCHED_DIRS:
        if os.path.isdir(directory):
            for name in sorted(os.listdir(directory)):
                full = os.path.join(directory, name)
                if os.path.isfile(full):
                    paths.append(full)
    for path in paths:
        if os.path.isfile(path):
            files[path] = hash_file(path)
    return files


def login_users():
    users = []
    with open("/etc/passwd") as f:
        for line in f:
            parts = line.strip().split(":")
            if len(parts) >= 7 and not parts[6].endswith(("nologin", "false", "sync")):
                users.append(parts[0])
    return users


def integrity():
    current = snapshot()
    if not os.path.exists(BASELINE):
        write_baseline(current)
        return {"baseline": "created", "watched": len(current), "loginUsers": login_users(), "alerts": []}
    with open(BASELINE) as f:
        baseline = json.load(f)
    old = baseline.get("files", {})
    changed = sorted(p for p in current if p in old and current[p] != old[p])
    added = sorted(p for p in current if p not in old)
    removed = sorted(p for p in old if p not in current)
    alerts = [f"integrity: {p} changed" for p in changed]
    alerts += [f"integrity: {p} added" for p in added]
    alerts += [f"integrity: {p} removed" for p in removed]
    return {
        "baselineFrom": baseline.get("createdAt"),
        "watched": len(current),
        "changed": changed,
        "added": added,
        "removed": removed,
        "loginUsers": login_users(),
        "alerts": alerts,
    }


def write_baseline(files):
    os.makedirs(os.path.dirname(BASELINE), mode=0o700, exist_ok=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    with open(BASELINE, "w") as f:
        json.dump({"createdAt": stamp, "files": files}, f, indent=1)
    os.chmod(BASELINE, 0o600)


def report():
    sections = {
        "system": safe(system),
        "containers": safe(containers),
        "stationProcesses": safe(station_processes),
        "stationLogs": safe(station_logs),
        "traffic": safe(traffic),
        "ssh": safe(ssh),
        "ports": safe(ports),
        "integrity": safe(integrity),
    }
    alerts = []
    for name, section in sections.items():
        if "error" in section:
            alerts.append(f"{name}: check failed ({section['error']})")
        alerts.extend(section.pop("alerts", []) if isinstance(section, dict) else [])
    return {
        "ok": True,
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "window": WINDOW,
        "alerts": alerts,
        **sections,
    }


# ---------- self-test ----------

FIXTURE_SSH = """\
Accepted publickey for monitor from 203.0.113.5 port 50122 ssh2: ED25519 SHA256:abc
Accepted publickey for monitor from 203.0.113.5 port 50123 ssh2: ED25519 SHA256:abc
Accepted password for backdoor from 198.51.100.7 port 4444 ssh2
Invalid user admin from 192.0.2.10 port 3333
Failed password for invalid user admin from 192.0.2.10 port 3333 ssh2
Connection closed by authenticating user root 192.0.2.11 port 2222 [preauth]
"""

FIXTURE_CADDY = "\n".join(
    [
        json.dumps({"ts": 1797000000.0, "request": {"remote_ip": "192.0.2.1", "uri": "/api/cargo?q=x"}, "status": 200}),
        json.dumps({"ts": 1797000001.0, "request": {"remote_ip": "192.0.2.1", "uri": "/api/auth/pin"}, "status": 429}),
        json.dumps({"ts": 1797000002.0, "request": {"remote_ip": "192.0.2.2", "uri": "/"}, "status": 200}),
        '{"level":"info","msg":"not an access log"}',
        "plain text line",
    ]
)

FIXTURE_SS = """\
tcp LISTEN 0 4096 0.0.0.0:443 0.0.0.0:*
tcp LISTEN 0 4096 [::]:80 [::]:*
tcp LISTEN 0 128 0.0.0.0:22 0.0.0.0:*
tcp LISTEN 0 4096 127.0.0.53%lo:53 0.0.0.0:*
tcp LISTEN 0 5 0.0.0.0:4444 0.0.0.0:*
udp UNCONN 0 0 46.62.211.7%eth0:68 0.0.0.0:*
udp UNCONN 0 0 [::1]:323 [::]:*
udp UNCONN 0 0 0.0.0.0:5353 0.0.0.0:*
"""

FIXTURE_TOP = """\
UID PID PPID C STIME TTY TIME CMD
1000 101 100 0 10:00 ? 00:00:00 dumb-init -- node dist/index.js
1000 102 101 0 10:00 ? 00:00:01 node dist/index.js
1000 103 102 0 10:01 ? 00:00:00 /usr/local/bin/node --max-old-space-size=64 -e "use strict"
1000 104 102 0 10:02 ? 00:00:00 /bin/sh -c nc -l 4444
"""


def selftest():
    s = parse_ssh(FIXTURE_SSH)
    assert s["acceptedLogins"][0] == {
        "method": "publickey", "user": "monitor", "ip": "203.0.113.5", "fingerprint": "SHA256:abc", "count": 2,
    }, s["acceptedLogins"]
    assert s["failedAttempts"] == 3, s
    assert any("password login accepted for backdoor" in a for a in s["alerts"]), s["alerts"]
    assert any("unexpected user backdoor" in a for a in s["alerts"]), s["alerts"]

    c = parse_caddy(FIXTURE_CADDY)
    assert c["requests"] == 3 and c["uniqueIps"] == 2, c
    assert c["byStatus"] == {"2xx": 2, "4xx": 1, "429": 1}, c["byStatus"]
    assert c["topPaths"][0][0] in ("/api/cargo", "/api/auth/pin", "/"), c

    p = parse_ss(FIXTURE_SS)
    assert p["unexpected"] == ["tcp/4444", "udp/5353"], p
    assert "udp/68" in p["publicPorts"] and "udp/323" not in p["publicPorts"], p

    t = parse_top(FIXTURE_TOP)
    assert t["count"] == 4 and len(t["unexpected"]) == 1 and "nc -l" in t["unexpected"][0], t

    print("selftest ok")


def main(argv):
    if argv == ["--selftest"]:
        selftest()
        return 0
    if argv == ["--rebaseline"]:
        if os.geteuid() != 0:
            print("--rebaseline must run as root", file=sys.stderr)
            return 1
        write_baseline(snapshot())
        print("baseline written")
        return 0
    if argv:
        print("usage: ratchet-report [--rebaseline | --selftest]", file=sys.stderr)
        return 2
    print(json.dumps(report(), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
