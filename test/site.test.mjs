// Run with: npm test (Node 22 or later, nothing to install)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  load(url, context, next) {
    if (!url.endsWith(".html")) return next(url, context);
    const text = readFileSync(new URL(url), "utf8");
    return {
      format: "module",
      shortCircuit: true,
      source: `export default ${JSON.stringify(text)}`,
    };
  },
});
console.log = () => {};
const { default: site } = await import("../src/index.js");
const get = (path, init) =>
  site.fetch(new Request(`https://eaglesheet.com${path}`, init), {}, {});

test("the game is the home page", async () => {
  for (const path of ["/", "/index.html"]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    const body = await response.text();
    assert.match(body, /Six AI projects/);
    assert.match(body, /class="tools" href="\/tools"/);
    assert.doesNotMatch(body, /Shared hotel data/);
  }
});

test("every old address still answers", async () => {
  const pages = {
    "/tools": "8 tools",
    "/scaffold": 'id="sample"',
    "/convert": "CSV",
    "/in-list": "SQL IN list",
    "/dedupe": "Dedupe",
    "/format": 'id="format-input"',
    "/lint": 'id="sql-input"',
    "/names": 'id="names-input"',
    "/compare": "Compare",
    "/about": "pocket toolkit",
    "/privacy": "stay",
  };
  for (const [path, words] of Object.entries(pages)) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    const body = await response.text();
    assert.ok(body.includes(words), path);
    assert.ok(body.includes('href="/tools"'), path);
  }
});

test("colours and logo need no other site", async () => {
  for (const path of ["/", "/tools", "/lint", "/about", "/privacy", "/missing"]) {
    const response = await get(path);
    const body = await response.text();
    const loaded = [
      ...body.matchAll(/<(?:link|img|script)\b[^>]*?(?:href|src)="(https?:[^"]+)"/g),
    ]
      .map((match) => new URL(match[1]).hostname)
      .filter((host) => !["fonts.googleapis.com", "fonts.gstatic.com", "eaglesheet.com"].includes(host));
    assert.deepEqual(loaded, [], path);
    assert.ok(!response.headers.get("content-security-policy").includes("congtam.net"), path);
    if (path !== "/") {
      assert.ok(body.includes('<img src="data:image/svg+xml,'), path);
      assert.match(body, /--tt-paper: #fbfaf7/, path);
    }
  }
});

test("unknown pages and writes are refused", async () => {
  assert.equal((await get("/missing")).status, 404);
  assert.equal((await get("/", { method: "POST" })).status, 405);
});
