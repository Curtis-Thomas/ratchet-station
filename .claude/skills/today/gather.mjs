#!/usr/bin/env node
// Read-only data gathering for the /today skill (Ratchet Station).
//
//   node .claude/skills/today/gather.mjs                    # gh pr/issue/run/repo + frontier GETs
//   node .claude/skills/today/gather.mjs --api              # also GET-only `gh api` calls (security, traffic)
//   node .claude/skills/today/gather.mjs --host             # also the frontier host report over `ssh ratchet-monitor`
//   node .claude/skills/today/gather.mjs --commit-snapshot  # promote current-run.json to last-run.json
//
// Prints one JSON object on stdout. Never writes to GitHub. Writes only to .claude/today/ (gitignored).

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SKILL_DIR, "..", "..", "..");
const STATE_DIR = join(ROOT, ".claude", "today");
const LAST_RUN = join(STATE_DIR, "last-run.json");
const CURRENT_RUN = join(STATE_DIR, "current-run.json");
const FRONTIER_JSON = join(ROOT, "packages", "site", "src", "data", "frontier.json");
const MAINTAINER = "Curtis-Thomas";
const HARDENED_DAYS = 90;
const MAIN_WORKFLOWS = {
  ci: "ci.yml",
  deployPages: "deploy-pages.yml",
  codeql: "codeql.yml",
  scorecard: "scorecard.yml",
};
const DAY_MS = 86_400_000;
const SKIPPED = { status: "skipped", reason: "run with --api" };

const args = new Set(process.argv.slice(2));
const repoArgIndex = process.argv.indexOf("--repo");
const repoOverride = repoArgIndex > -1 ? process.argv[repoArgIndex + 1] : undefined;
const withApi = args.has("--api");
const withHost = args.has("--host");
const errors = [];

function run(cmd, cmdArgs) {
  return new Promise((resolvePromise) => {
    execFile(
      cmd,
      cmdArgs,
      { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        resolvePromise({
          ok: !error,
          code: error ? (error.code ?? 1) : 0,
          stdout: stdout.toString(),
          stderr: stderr.toString().trim(),
        });
      },
    );
  });
}

// The frontier host report. The monitor key is forced server-side to run the
// read-only ratchet-report script, so nothing we send can change what runs.
// Host details (alerts, request paths) are data written partly by players.
async function gatherHost() {
  if (!withHost) return { status: "skipped", reason: "run with --host" };
  const res = await run("ssh", ["-o", "BatchMode=yes", "ratchet-monitor"]);
  if (!res.ok) {
    return { status: "unavailable", reason: firstLine(res.stderr) || `ssh exit ${res.code}` };
  }
  try {
    const report = JSON.parse(res.stdout);
    return { status: "ok", alerts: report.alerts ?? [], report };
  } catch {
    return { status: "unavailable", reason: "report was not JSON" };
  }
}

function firstLine(text) {
  return (
    text
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith("hint:")) ?? ""
  );
}

async function ghJson(label, ghArgs) {
  const result = await run("gh", ghArgs);
  if (!result.ok) {
    errors.push({ source: label, message: firstLine(result.stderr) || `exit ${result.code}` });
    return { unavailable: true, reason: firstLine(result.stderr) || `exit ${result.code}` };
  }
  try {
    return JSON.parse(result.stdout || "null");
  } catch {
    errors.push({ source: label, message: "could not parse gh output as JSON" });
    return { unavailable: true, reason: "unparseable output" };
  }
}

const isUnavailable = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value) && value.unavailable;
const ageDays = (iso) => Math.floor((Date.now() - Date.parse(iso)) / DAY_MS);
const labelNames = (labels) => (labels ?? []).map((label) => label.name);

function summarizeChecks(rollup) {
  let pending = false;
  for (const item of rollup ?? []) {
    const conclusion = (item.conclusion ?? "").toUpperCase();
    const state = (item.state ?? "").toUpperCase();
    const status = (item.status ?? "").toUpperCase();
    if (
      ["FAILURE", "TIMED_OUT", "CANCELLED", "STARTUP_FAILURE"].includes(conclusion) ||
      ["FAILURE", "ERROR"].includes(state)
    ) {
      return "failing";
    }
    if ((status && status !== "COMPLETED") || ["PENDING", "EXPECTED"].includes(state))
      pending = true;
  }
  if ((rollup ?? []).length === 0) return "none";
  return pending ? "pending" : "passing";
}

async function checkAuth() {
  const result = await run("gh", ["auth", "status"]);
  if (result.code === "ENOENT") {
    return { ok: false, error: "gh-not-installed", message: "The GitHub CLI (gh) is not on PATH." };
  }
  if (!result.ok) {
    return {
      ok: false,
      error: "gh-not-authenticated",
      message: firstLine(result.stderr) || "Run `gh auth login` and try again.",
    };
  }
  return { ok: true };
}

// Only the maintainer and Dependabot should ever have an open PR: everyone
// else's is closed by the issues-only workflow. Anything else open means that
// workflow missed it.
async function gatherPrs(repo) {
  const list = await ghJson("pr list", [
    "pr",
    "list",
    "--repo",
    repo,
    "--state",
    "open",
    "--limit",
    "100",
    "--json",
    "number,title,author,url,createdAt,isDraft,labels,mergeable,statusCheckRollup,headRefName",
  ]);
  if (isUnavailable(list)) return { unavailable: true, reason: list.reason };
  const shape = (pr) => ({
    number: pr.number,
    title: pr.title,
    author: pr.author?.login ?? "unknown",
    url: pr.url,
    ageDays: ageDays(pr.createdAt),
    isDraft: pr.isDraft,
    labels: labelNames(pr.labels),
    mergeable: pr.mergeable,
    ci: summarizeChecks(pr.statusCheckRollup),
    branch: pr.headRefName,
  });
  const prs = list.map(shape);
  const isBot = (pr) => pr.author === "app/dependabot" || pr.author === "dependabot[bot]";
  return {
    maintainer: prs.filter((pr) => pr.author === MAINTAINER),
    dependabot: prs.filter(isBot),
    autoCloseMissed: prs.filter((pr) => pr.author !== MAINTAINER && !isBot(pr)),
  };
}

const TYPE_LABELS = {
  "type:hack-claim": "claims",
  "type:challenge-idea": "ideas",
  "type:writeup": "writeups",
  "type:game-bug": "bugs",
};

function parseClaimBody(body) {
  // Issue forms render "### Label\n\nvalue". Pull the fields /today needs, never the flag.
  const field = (label) => {
    const match = body?.match(new RegExp(`### ${label}\\s*\\n+([^\\n]+)`));
    const value = match?.[1]?.trim();
    return value && value !== "_No response_" ? value : null;
  };
  return { version: field("Frontier version"), category: field("Which flag\\?") };
}

async function gatherIssues(repo, lastRunAt) {
  const list = await ghJson("issue list", [
    "issue",
    "list",
    "--repo",
    repo,
    "--state",
    "open",
    "--limit",
    "300",
    "--json",
    "number,title,author,url,createdAt,updatedAt,labels,comments,body",
  ]);
  if (isUnavailable(list)) return { unavailable: true, reason: list.reason };
  const since = lastRunAt ? Date.parse(lastRunAt) : Date.now() - 7 * DAY_MS;
  const buckets = { claims: [], ideas: [], writeups: [], bugs: [], other: [] };
  const all = [];
  for (const issue of list) {
    const labels = labelNames(issue.labels);
    const last = issue.comments?.at(-1);
    const shaped = {
      number: issue.number,
      title: issue.title,
      author: issue.author?.login ?? "unknown",
      url: issue.url,
      createdAt: issue.createdAt,
      ageDays: ageDays(issue.createdAt),
      updatedDaysAgo: ageDays(issue.updatedAt),
      labels,
      comments: issue.comments?.length ?? 0,
      lastCommentBy: last?.author?.login ?? null,
      isNew: Date.parse(issue.createdAt) > since,
      needsTriage: labels.includes("status:needs-triage"),
      needsInfoAuthorReplied:
        labels.includes("status:needs-info") && last?.author?.login === issue.author?.login,
    };
    const type = labels.map((l) => TYPE_LABELS[l]).find(Boolean) ?? "other";
    if (type === "claims") {
      Object.assign(shaped, parseClaimBody(issue.body), {
        status: labels.find((l) => l.startsWith("status:")) ?? null,
      });
    }
    buckets[type].push(shaped);
    all.push(shaped);
  }
  // Race order: earliest claim first. Creation time decides first blood.
  buckets.claims.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const unverified = buckets.claims.filter(
    (c) => !["status:valid", "status:invalid", "status:late", "status:patched"].includes(c.status),
  );
  return {
    open: list.length,
    claims: buckets.claims,
    unverifiedClaims: unverified.map((c) => c.number),
    ideas: buckets.ideas,
    writeups: buckets.writeups,
    bugs: buckets.bugs,
    other: buckets.other,
    newSinceLastRun: all.filter((i) => i.isNew).map((i) => i.number),
    needsTriage: all.filter((i) => i.needsTriage).map((i) => i.number),
    needsInfoAuthorReplied: all.filter((i) => i.needsInfoAuthorReplied).map((i) => i.number),
  };
}

async function gatherMainHealth(repo) {
  const entries = await Promise.all(
    Object.entries(MAIN_WORKFLOWS).map(async ([key, file]) => {
      const result = await run("gh", [
        "run",
        "list",
        "--repo",
        repo,
        "--workflow",
        file,
        "--branch",
        "main",
        "--limit",
        "1",
        "--json",
        "status,conclusion,createdAt,event,url,displayTitle,headSha",
      ]);
      if (!result.ok) {
        const reason = firstLine(result.stderr);
        const notFound = /could not find any workflows|not found/i.test(reason);
        return [key, { workflow: file, status: notFound ? "not-found" : "unavailable", reason }];
      }
      const latest = JSON.parse(result.stdout || "[]")[0];
      if (!latest) return [key, { workflow: file, status: "no-runs-on-main" }];
      return [
        key,
        {
          workflow: file,
          status: latest.status,
          conclusion: latest.conclusion || null,
          ageDays: ageDays(latest.createdAt),
          title: latest.displayTitle,
          sha: latest.headSha.slice(0, 7),
          url: latest.url,
        },
      ];
    }),
  );
  const health = Object.fromEntries(entries);
  const broken = Object.entries(health)
    .filter(([, value]) => ["failure", "timed_out", "startup_failure"].includes(value.conclusion))
    .map(([key]) => key);
  return { ...health, broken };
}

async function getJson(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    return { ok: true, data: await res.json().catch(() => null) };
  } catch (error) {
    return { ok: false, reason: String(error?.cause?.code ?? error?.message ?? error) };
  }
}

// Reads the site's game data and, when a frontier is live, checks it with two
// GET requests: /healthz and /api/version (which publishes flag hashes only).
async function gatherFrontier() {
  if (!existsSync(FRONTIER_JSON)) return { status: "no-data", reason: "frontier.json missing" };
  let data;
  try {
    data = JSON.parse(await readFile(FRONTIER_JSON, "utf8"));
  } catch {
    return { status: "no-data", reason: "frontier.json unparseable" };
  }
  const version = data.versions?.find((v) => v.status === "frontier");
  if (!version) return { status: "no-frontier" };

  const falls = version.flags
    .map((f) => f.firstBlood?.capturedAt)
    .filter(Boolean)
    .map((d) => Date.parse(d))
    .sort((a, b) => a - b);
  const launched = Boolean(version.launchedAt);
  const end = falls[0] ?? Date.now();
  const daysUnbroken = launched
    ? Math.max(0, Math.floor((end - Date.parse(version.launchedAt)) / DAY_MS))
    : 0;
  const base = {
    version: version.version,
    url: data.frontierUrl ?? null,
    launched,
    launchedAt: version.launchedAt ?? null,
    daysUnbroken,
    broken: falls.length > 0,
    hardened: daysUnbroken >= HARDENED_DAYS,
    daysToHardened: launched && !falls.length ? Math.max(0, HARDENED_DAYS - daysUnbroken) : null,
    flags: version.flags.map((f) => ({
      id: f.id,
      owasp: f.owasp,
      firstBlood: f.firstBlood?.handle ?? null,
    })),
  };
  if (!data.frontierUrl) return { status: "not-live", ...base };

  const root = data.frontierUrl.replace(/\/+$/, "");
  const [health, live] = await Promise.all([
    getJson(`${root}/healthz`),
    getJson(`${root}/api/version`),
  ]);
  const published = Object.fromEntries(version.flags.map((f) => [f.id, f.sha256]));
  const liveHashes = live.ok ? (live.data?.flagSha256 ?? {}) : {};
  const hashMismatch = live.ok
    ? Object.keys(published).filter((id) => published[id] && liveHashes[id] !== published[id])
    : null;
  return {
    status: health.ok ? "up" : "down",
    ...base,
    healthReason: health.ok ? null : health.reason,
    liveVersion: live.ok ? (live.data?.version ?? null) : null,
    versionMismatch: live.ok ? live.data?.version !== version.version : null,
    hashMismatch,
  };
}

async function gatherCounts(repo) {
  const [info, closedIssues] = await Promise.all([
    ghJson("repo view", [
      "repo",
      "view",
      repo,
      "--json",
      "stargazerCount,forkCount,watchers,issues,pullRequests",
    ]),
    ghJson("closed issues", [
      "issue",
      "list",
      "--repo",
      repo,
      "--state",
      "closed",
      "--limit",
      "1000",
      "--json",
      "number",
    ]),
  ]);
  const i = isUnavailable(info) ? {} : info;
  return {
    stars: i.stargazerCount ?? null,
    forks: i.forkCount ?? null,
    watchers: i.watchers?.totalCount ?? null,
    openIssues: i.issues?.totalCount ?? null,
    closedIssues: Array.isArray(closedIssues) ? closedIssues.length : null,
    openPrs: i.pullRequests?.totalCount ?? null,
  };
}

async function apiGet(label, path) {
  const result = await run("gh", ["api", "--method", "GET", path]);
  if (!result.ok)
    return { status: "unavailable", reason: firstLine(result.stderr) || `exit ${result.code}` };
  try {
    return { status: "ok", data: JSON.parse(result.stdout) };
  } catch {
    errors.push({ source: label, message: "could not parse gh api output" });
    return { status: "unavailable", reason: "unparseable output" };
  }
}

function summarizeAlerts(result, severityOf) {
  if (result.status !== "ok") return result;
  const alerts = Array.isArray(result.data) ? result.data : [];
  const bySeverity = {};
  for (const alert of alerts) {
    const severity = severityOf(alert) ?? "unknown";
    bySeverity[severity] = (bySeverity[severity] ?? 0) + 1;
  }
  return {
    status: "ok",
    open: alerts.length,
    bySeverity,
    items: alerts.slice(0, 10).map((alert) => ({
      number: alert.number,
      severity: severityOf(alert) ?? "unknown",
      summary:
        alert.security_advisory?.summary ??
        alert.rule?.description ??
        alert.secret_type_display_name ??
        "",
      path: alert.most_recent_instance?.location?.path,
      url: alert.html_url,
    })),
  };
}

async function gatherApi(repo) {
  if (!withApi) {
    return {
      security: { dependabotAlerts: SKIPPED, codeScanning: SKIPPED, secretScanning: SKIPPED },
      traffic: SKIPPED,
    };
  }
  const base = `repos/${repo}`;
  const [dependabot, codeScanning, secretScanning, views, clones, referrers] = await Promise.all([
    apiGet("dependabot alerts", `${base}/dependabot/alerts?state=open&per_page=100`),
    apiGet("code scanning alerts", `${base}/code-scanning/alerts?state=open&per_page=100`),
    apiGet("secret scanning alerts", `${base}/secret-scanning/alerts?state=open&per_page=100`),
    apiGet("traffic views", `${base}/traffic/views`),
    apiGet("traffic clones", `${base}/traffic/clones`),
    apiGet("traffic referrers", `${base}/traffic/popular/referrers`),
  ]);
  const ok = (r) => r.status === "ok";
  const traffic =
    ok(views) || ok(clones) || ok(referrers)
      ? {
          status: "ok",
          views14d: ok(views) ? { count: views.data.count, uniques: views.data.uniques } : views,
          clones14d: ok(clones)
            ? { count: clones.data.count, uniques: clones.data.uniques }
            : clones,
          topReferrers: ok(referrers)
            ? referrers.data
                .slice(0, 5)
                .map((r) => ({ referrer: r.referrer, count: r.count, uniques: r.uniques }))
            : referrers,
        }
      : { status: "unavailable", reason: views.reason };
  return {
    security: {
      dependabotAlerts: summarizeAlerts(
        dependabot,
        (a) => a.security_advisory?.severity ?? a.security_vulnerability?.severity,
      ),
      // Code scanning will flag the station's intentional vulnerabilities.
      // /today separates alerts under packages/station/ from everything else.
      codeScanning: summarizeAlerts(
        codeScanning,
        (a) => a.rule?.security_severity_level ?? a.rule?.severity,
      ),
      secretScanning: summarizeAlerts(secretScanning, () => "secret"),
    },
    traffic,
  };
}

async function readJson(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}

const delta = (a, b) => (typeof a === "number" && typeof b === "number" ? a - b : null);

function buildSnapshot(result) {
  const openOf = (v) => (v?.status === "ok" ? v.open : null);
  const prs = result.prs.unavailable
    ? []
    : [...result.prs.maintainer, ...result.prs.dependabot, ...result.prs.autoCloseMissed];
  return {
    generatedAt: result.generatedAt,
    repo: result.repo,
    hostAlerts: result.host.status === "ok" ? result.host.alerts.length : null,
    stats: result.stats.counts,
    traffic:
      result.stats.traffic?.status === "ok"
        ? {
            views: result.stats.traffic.views14d?.count ?? null,
            clones: result.stats.traffic.clones14d?.count ?? null,
          }
        : null,
    security: {
      dependabotAlerts: openOf(result.security.dependabotAlerts),
      codeScanning: openOf(result.security.codeScanning),
      secretScanning: openOf(result.security.secretScanning),
    },
    frontier: {
      status: result.frontier.status,
      daysUnbroken: result.frontier.daysUnbroken ?? null,
    },
    openPrNumbers: prs.map((p) => p.number).sort((a, b) => a - b),
    openIssueNumbers: result.issues.unavailable
      ? []
      : [
          ...result.issues.claims,
          ...result.issues.ideas,
          ...result.issues.writeups,
          ...result.issues.bugs,
          ...result.issues.other,
        ]
          .map((i) => i.number)
          .sort((a, b) => a - b),
  };
}

function buildDiff(snapshot, previous) {
  if (!previous) return { firstRun: true };
  const stats = {};
  for (const key of Object.keys(snapshot.stats ?? {}))
    stats[key] = delta(snapshot.stats[key], previous.stats?.[key]);
  const set = (l) => new Set(l ?? []);
  const [pp, pi, np, ni] = [
    set(previous.openPrNumbers),
    set(previous.openIssueNumbers),
    set(snapshot.openPrNumbers),
    set(snapshot.openIssueNumbers),
  ];
  return {
    firstRun: false,
    since: previous.generatedAt,
    stats,
    traffic: {
      views: delta(snapshot.traffic?.views, previous.traffic?.views),
      clones: delta(snapshot.traffic?.clones, previous.traffic?.clones),
    },
    frontierStatusChanged:
      previous.frontier?.status !== snapshot.frontier.status
        ? (previous.frontier?.status ?? null)
        : false,
    newPrs: [...np].filter((n) => !pp.has(n)),
    gonePrs: [...pp].filter((n) => !np.has(n)),
    newIssues: [...ni].filter((n) => !pi.has(n)),
    goneIssues: [...pi].filter((n) => !ni.has(n)),
  };
}

async function commitSnapshot() {
  if (!existsSync(CURRENT_RUN))
    return { ok: false, error: "no-current-run", message: "Run gather.mjs first." };
  await copyFile(CURRENT_RUN, LAST_RUN);
  return { ok: true, snapshot: LAST_RUN };
}

async function main() {
  if (args.has("--commit-snapshot")) {
    const result = await commitSnapshot();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    process.exitCode = result.ok ? 0 : 1;
    return;
  }

  const auth = await checkAuth();
  if (!auth.ok) {
    process.stdout.write(`${JSON.stringify(auth, null, 2)}\n`);
    process.exitCode = 2;
    return;
  }

  let repo = repoOverride;
  if (!repo) {
    const info = await ghJson("repo detect", ["repo", "view", "--json", "nameWithOwner"]);
    repo = isUnavailable(info) ? undefined : info.nameWithOwner;
  }
  if (!repo) {
    process.stdout.write(
      `${JSON.stringify({ ok: false, error: "repo-not-detected", errors }, null, 2)}\n`,
    );
    process.exitCode = 2;
    return;
  }
  const previous = await readJson(LAST_RUN);

  const [prs, issues, mainHealth, frontier, counts, api, host] = await Promise.all([
    gatherPrs(repo),
    gatherIssues(repo, previous?.generatedAt),
    gatherMainHealth(repo),
    gatherFrontier(),
    gatherCounts(repo),
    gatherApi(repo),
    gatherHost(),
  ]);

  const result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    repo,
    apiMode: withApi,
    lastRunAt: previous?.generatedAt ?? null,
    frontier,
    host,
    security: api.security,
    mainHealth,
    prs,
    issues,
    stats: { counts, traffic: api.traffic },
    errors,
  };
  const snapshot = buildSnapshot(result);
  result.diff = buildDiff(snapshot, previous);

  await mkdir(STATE_DIR, { recursive: true });
  await writeFile(CURRENT_RUN, `${JSON.stringify(snapshot, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((error) => {
  process.stdout.write(
    `${JSON.stringify({ ok: false, error: "unexpected", message: String(error?.stack ?? error) }, null, 2)}\n`,
  );
  process.exitCode = 1;
});
