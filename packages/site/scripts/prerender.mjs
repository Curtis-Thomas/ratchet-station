// Runs after `vite build` and `vite build --ssr`: puts the rendered page and
// its JSON-LD into dist/index.html, and writes llms.txt and sitemap.xml.
import { readFile, rm, writeFile } from "node:fs/promises";

const dist = new URL("../dist/", import.meta.url);
const server = new URL("../dist-server/", import.meta.url);

const { render, structuredData, llmsTxt } = await import(new URL("entry-server.js", server).href);

const now = new Date();
const indexPath = new URL("index.html", dist);
const template = await readFile(indexPath, "utf8");
if (!template.includes("<!--app-html-->") || !template.includes("<!--app-head-->"))
  throw new Error("index.html is missing the <!--app-html--> or <!--app-head--> marker");

// "</" can't appear inside the JSON-LD script element.
const jsonLd = JSON.stringify(structuredData()).replaceAll("</", "<\\/");
const html = template
  .replace("<!--app-head-->", `<script type="application/ld+json">${jsonLd}</script>`)
  .replace("<!--app-html-->", render(now));
await writeFile(indexPath, html);

await writeFile(new URL("llms.txt", dist), llmsTxt(now));
await writeFile(
  new URL("sitemap.xml", dist),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://ratchetstation.dev/</loc>
    <lastmod>${now.toISOString().slice(0, 10)}</lastmod>
  </url>
</urlset>
`,
);

await rm(server, { recursive: true, force: true });
console.log("prerendered index.html, llms.txt and sitemap.xml");
