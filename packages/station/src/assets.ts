export const STYLE_CSS = `
:root { color-scheme: dark; --bg: #070b14; --panel: #0e1626; --line: #1f2c45; --text: #d7e2f5;
  --muted: #7f90ad; --accent: #f5a524; --ok: #3ccf91; --bad: #ff5d73; }
* { box-sizing: border-box; }
body { margin: 0; background: radial-gradient(circle at 20% -10%, #14213d 0, var(--bg) 55%) fixed;
  color: var(--text); font: 15px/1.55 ui-monospace, "Cascadia Code", "JetBrains Mono", Menlo, monospace; }
header { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--line); background: rgba(7, 11, 20, 0.8); }
header .brand { color: var(--accent); font-weight: 700; letter-spacing: 0.12em; text-decoration: none; }
nav { display: flex; flex-wrap: wrap; gap: 1rem; flex: 1; }
nav a, header .who { color: var(--muted); text-decoration: none; }
nav a:hover { color: var(--text); }
main { max-width: 860px; margin: 2rem auto; padding: 0 1.25rem; }
h1 { font-size: 1.4rem; letter-spacing: 0.06em; margin: 0 0 1rem; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 1.25rem; margin-bottom: 1.25rem; }
label { display: block; margin: 0.75rem 0 0.25rem; color: var(--muted); }
input { width: 100%; max-width: 360px; padding: 0.55rem 0.7rem; background: #050912; color: var(--text);
  border: 1px solid var(--line); border-radius: 4px; font: inherit; }
button { margin-top: 1rem; padding: 0.55rem 1.1rem; background: var(--accent); color: #1a1000; border: 0;
  border-radius: 4px; font: inherit; font-weight: 700; cursor: pointer; }
button.link { background: none; color: var(--muted); padding: 0; margin: 0; font-weight: 400; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 0.45rem 0.5rem; border-bottom: 1px solid var(--line); vertical-align: top; }
th { color: var(--muted); font-weight: 400; }
a { color: var(--accent); }
.msg { min-height: 1.4em; margin-top: 0.75rem; color: var(--bad); }
.msg.ok { color: var(--ok); }
.muted { color: var(--muted); }
.flag { font-size: 1.1rem; color: var(--ok); word-break: break-all; }
footer { max-width: 860px; margin: 3rem auto 2rem; padding: 0 1.25rem; color: var(--muted); font-size: 0.85rem; }
`;

// Rendered with textContent only: user-controlled data never becomes HTML.
export const CLIENT_JS = `
"use strict";
const $ = (s) => document.querySelector(s);
const el = (tag, text) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = String(text); return e; };

async function api(path, options) {
  const res = await fetch(path, { credentials: "same-origin", ...options });
  let body = {};
  try { body = await res.json(); } catch {}
  return { ok: res.ok, status: res.status, body };
}

for (const form of document.querySelectorAll("form[data-endpoint]")) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const msg = form.querySelector(".msg");
    msg.className = "msg"; msg.textContent = "";
    const data = Object.fromEntries(new FormData(form).entries());
    const res = await api(form.dataset.endpoint, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
    });
    if (res.ok) { location.href = form.dataset.next || "/"; return; }
    msg.textContent = res.body.error || "Request failed (" + res.status + ")";
  });
}

const logout = $("#logout");
if (logout) logout.addEventListener("click", async () => { await api("/api/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); location.href = "/"; });

const roster = $("#roster");
if (roster) {
  api("/api/crew").then((res) => {
    if (!res.ok) { roster.replaceWith(el("p", res.body.error || "Could not load the roster.")); return; }
    for (const m of res.body.crew) {
      const tr = el("tr");
      tr.append(el("td", m.callsign), el("td", m.name), el("td", m.role));
      const td = el("td"); const a = el("a", "record"); a.href = "/crew/" + m.id; td.append(a); tr.append(td);
      roster.append(tr);
    }
  });
}

const record = $("#record");
if (record) {
  api("/api/crew/" + encodeURIComponent(record.dataset.id)).then((res) => {
    if (!res.ok) { record.replaceWith(el("p", res.body.error || "Record unavailable.")); return; }
    const m = res.body;
    const rows = [["Callsign", m.callsign], ["Name", m.name], ["Role", m.role], ["Joined", m.joinedAt], ["Private log", m.privateLog || "(empty)"]];
    for (const [k, v] of rows) { const tr = el("tr"); tr.append(el("th", k), el("td", v)); record.append(tr); }
  });
}

const cargoForm = $("#cargo-form");
if (cargoForm) {
  cargoForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const out = $("#cargo-results"); const msg = cargoForm.querySelector(".msg");
    out.textContent = ""; msg.textContent = "";
    const q = new FormData(cargoForm).get("q") || "";
    const res = await api("/api/cargo?q=" + encodeURIComponent(q));
    if (!res.ok) { msg.textContent = res.body.error + (res.body.detail ? ": " + res.body.detail : ""); return; }
    if (res.body.results.length === 0) { msg.textContent = "No matching cargo."; return; }
    for (const r of res.body.results) {
      const tr = el("tr");
      for (const v of Object.values(r)) tr.append(el("td", v));
      out.append(tr);
    }
  });
}

const dutiesBody = $("#duties");
if (dutiesBody) {
  const storesMsg = $("#stores-msg");
  const post = (path, body) => api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  async function loadStores() {
    const res = await api("/api/stores");
    if (!res.ok) { storesMsg.textContent = res.body.error || "Could not load stores."; return; }
    $("#chits").textContent = res.body.chits;
    $("#locker-price").textContent = res.body.lockerPrice;
    dutiesBody.textContent = "";
    for (const duty of res.body.duties) {
      const tr = el("tr");
      tr.append(el("td", duty.title), el("td", duty.pay), el("td", duty.status));
      const td = el("td");
      if (duty.status === "available" || duty.status === "assigned") {
        const button = el("button", duty.status === "assigned" ? "Mark complete" : "Accept");
        button.type = "button";
        button.addEventListener("click", async () => {
          storesMsg.textContent = "";
          const done = await post(duty.status === "assigned" ? "/api/shifts/complete" : "/api/shifts/accept", { duty: duty.code });
          if (!done.ok) { storesMsg.textContent = done.body.error || "Request failed."; return; }
          await loadStores();
        });
        td.append(button);
      }
      tr.append(td);
      dutiesBody.append(tr);
    }
  }
  $("#locker").addEventListener("click", async () => {
    storesMsg.textContent = "";
    const res = await post("/api/stores/locker", {});
    if (!res.ok) { storesMsg.textContent = res.body.error || "Request failed."; return; }
    $("#locker-contents").textContent = res.body.contents;
    await loadStores();
  });
  loadStores();
}
`;
