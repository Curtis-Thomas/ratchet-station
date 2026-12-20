import type { CrewMember } from "./db.js";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function layout(
  title: string,
  body: string,
  user: CrewMember | undefined,
  version: string,
): string {
  const nav = user
    ? `<a href="/crew">Crew</a><a href="/cargo">Cargo</a><a href="/stores">Stores</a><a href="/bridge">Bridge</a>`
    : `<a href="/cargo">Cargo</a><a href="/login">Sign in</a><a href="/register">Join as visitor</a><a href="/bridge-access">Bridge access</a>`;
  const who = user
    ? `<span class="who">${escapeHtml(user.callsign)} · ${escapeHtml(user.role)}</span><button class="link" id="logout" type="button">sign out</button>`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Ratchet Station</title>
<link rel="stylesheet" href="/static/station.css">
</head>
<body>
<header><a class="brand" href="/">RATCHET STATION</a><nav>${nav}</nav>${who}</header>
<main>${body}</main>
<footer>Ratchet Station ${escapeHtml(version)} · a deliberately vulnerable target · <a href="https://github.com/Curtis-Thomas/ratchet-station/blob/main/RULES.md">rules of engagement</a></footer>
<script src="/static/station.js"></script>
</body>
</html>`;
}

export function homePage(): string {
  return `<h1>Welcome aboard</h1>
<div class="panel">
  <p>Ratchet Station keeps its crew records, cargo manifest and bridge controls on this terminal.</p>
  <p class="muted">Visitors may register, browse the public cargo manifest and see the crew roster. Signed-in crew can pick up duties in the stores. The bridge is for the commander only.</p>
</div>`;
}

function formPage(
  title: string,
  endpoint: string,
  next: string,
  fields: string,
  button: string,
): string {
  return `<h1>${title}</h1>
<form class="panel" data-endpoint="${endpoint}" data-next="${next}">
${fields}
<button type="submit">${button}</button>
<div class="msg" role="alert"></div>
</form>`;
}

export function loginPage(): string {
  return formPage(
    "Crew sign-in",
    "/api/login",
    "/crew",
    `<label for="callsign">Callsign</label><input id="callsign" name="callsign" autocomplete="username" required>
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>`,
    "Sign in",
  );
}

export function registerPage(): string {
  return formPage(
    "Join as a visitor",
    "/api/register",
    "/crew",
    `<label for="callsign">Callsign (3–24 characters: a–z, 0–9, _ or -)</label><input id="callsign" name="callsign" autocomplete="username" required>
<label for="password">Password (8+ characters)</label><input id="password" name="password" type="password" autocomplete="new-password" required>`,
    "Register",
  );
}

export function bridgeAccessPage(): string {
  return formPage(
    "Bridge access",
    "/api/auth/pin",
    "/bridge",
    `<p class="muted">Commander's console. Enter the four-digit bridge PIN.</p>
<label for="pin">PIN</label><input id="pin" name="pin" inputmode="numeric" maxlength="4" autocomplete="off" required>`,
    "Unlock",
  );
}

export function crewPage(): string {
  return `<h1>Crew roster</h1>
<div class="panel"><table><thead><tr><th>Callsign</th><th>Name</th><th>Role</th><th></th></tr></thead><tbody id="roster"></tbody></table></div>
<p><a href="/me">Your record</a></p>`;
}

export function recordPage(id: string): string {
  return `<h1>Crew record</h1>
<div class="panel"><table><tbody id="record" data-id="${escapeHtml(id)}"></tbody></table></div>`;
}

export function cargoPage(): string {
  return `<h1>Cargo manifest</h1>
<form class="panel" id="cargo-form">
<label for="q">Search by code or description</label><input id="q" name="q" maxlength="200">
<button type="submit">Search</button>
<div class="msg" role="alert"></div>
</form>
<div class="panel"><table><thead><tr><th>Code</th><th>Description</th><th>Origin</th><th>Destination</th><th>Mass (kg)</th></tr></thead><tbody id="cargo-results"></tbody></table></div>`;
}

export function storesPage(): string {
  return `<h1>Station stores</h1>
<div class="panel">
<p>Your balance: <span id="chits">0</span> chits</p>
<p class="muted">Complete station duties to earn chits, then spend them here. The sealed salvage locker is priced on the station manifest: <span id="locker-price"></span> chits.</p>
<button id="locker" type="button">Open the sealed salvage locker</button>
<div class="msg" role="alert" id="stores-msg"></div>
<p class="flag" id="locker-contents"></p>
</div>
<div class="panel"><table><thead><tr><th>Duty</th><th>Pay (chits)</th><th>Status</th><th></th></tr></thead><tbody id="duties"></tbody></table></div>`;
}

export function bridgePage(flag: string): string {
  return `<h1>Bridge</h1>
<div class="panel"><p>Welcome back, Commander. Station systems nominal.</p>
<p>Bridge authentication token:</p><p class="flag">${escapeHtml(flag)}</p></div>`;
}

export function messagePage(title: string, text: string): string {
  return `<h1>${escapeHtml(title)}</h1><div class="panel"><p>${escapeHtml(text)}</p></div>`;
}
