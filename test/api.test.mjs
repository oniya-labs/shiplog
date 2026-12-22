import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "dist");

const rawApi = fs.readFileSync(path.join(distDir, "api.js"), "utf8").replace(
  /^import\s+\{[^}]+\}\s+from\s+"https:\/\/unpkg\.com\/[^"]+";/m,
  'const nanoid = (n = 6) => "abc123".slice(0, n);'
);
const { default: api } = await import(`data:text/javascript;base64,${Buffer.from(rawApi).toString("base64")}`);
const { createClient } = await import(pathToFileURL(path.join(distDir, "client.js")).href);

test("ShipLog API & typed client full CRUD + filtering + validation lifecycle", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => api.fetch(new Request(new URL(input, "http://localhost"), init));

  try {
    const client = createClient("http://localhost");

    const health = await client.getHealth();
    assert.equal(health.ok, true);
    assert.equal(health.service, "shiplog");

    await assert.rejects(
      () => client.createItems({ title: "" }),
      (err) => err.status === 400
    );

    const a = await client.createItems({ title: "Offline Sync", category: "Feature", status: "shipped", votes: 5 });
    const b = await client.createItems({ title: "Typed Client", category: "DX", status: "planned", votes: 2 });
    assert.ok(a.id && b.id);

    const all = await client.getItems();
    assert.equal(all.length, 2);

    const shipped = await client.request("GET", "/api/items?status=shipped");
    assert.equal(shipped.length, 1);
    assert.equal(shipped[0].title, "Offline Sync");

    const updated = await client.updateItemsById(b.id, { votes: 3, status: "shipped" });
    assert.equal(updated.votes, 3);
    assert.equal(updated.status, "shipped");

    const del = await client.deleteItemsById(a.id);
    assert.equal(del.deleted, a.id);

    const openapi = JSON.parse(fs.readFileSync(path.join(distDir, "openapi.json"), "utf8"));
    assert.equal(openapi.openapi, "3.1.0");
    assert.ok(openapi.paths["/api/items/{id}"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
