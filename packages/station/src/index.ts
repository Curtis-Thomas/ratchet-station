import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const { app, close } = createApp(config);

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  const mode = config.production ? "production flags" : "dummy flags (local practice)";
  console.log(
    `Ratchet Station ${config.version} listening on ${info.address}:${info.port} with ${mode}`,
  );
  if (!config.production) {
    console.log(
      "Practice mode: the bridge PIN is random on every start. Set COMMANDER_PIN to fix it.",
    );
  }
});

// The station resets by exiting; the container runtime restarts it from a clean seed.
if (config.resetMinutes > 0) {
  setTimeout(() => {
    console.log("Scheduled reset.");
    close();
    // A hard stop if anything still holds the process open.
    setTimeout(() => process.kill(process.pid, "SIGKILL"), 2000).unref();
    process.exit(0);
  }, config.resetMinutes * 60_000).unref();
}
