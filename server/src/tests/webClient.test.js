import { mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, it } from "vitest";
import { createApp } from "../app.js";

const html = "<!doctype html><title>Café Rasa</title>";
let clientDist;
let app;

beforeAll(async () => {
  clientDist = await mkdtemp(join(tmpdir(), "cafe-rasa-client-"));
  await Promise.all([
    writeFile(join(clientDist, "index.html"), html),
    writeFile(join(clientDist, "site.js"), "console.log('Café Rasa');")
  ]);
  app = createApp({ clientDist });
});

afterAll(async () => {
  await Promise.all(["index.html", "site.js"].map((file) => unlink(join(clientDist, file))));
  await rmdir(clientDist);
});

it("serves the client at the root and on direct portal navigation", async () => {
  await Promise.all(["/", "/admin/analytics", "/user/bills"].map((route) =>
    request(app).get(route).set("Accept", "text/html").expect(200, html)
  ));
  await request(app).get("/site.js").expect(200, "console.log('Café Rasa');");
});

it("preserves API and asset errors when the client is enabled", async () => {
  await request(app).get("/api/v1/health").expect(200, { status: "ok" });
  await Promise.all(["/api/v1/missing", "/assets/missing.js", "/missing.css"].map((route) =>
    request(app).get(route).set("Accept", "text/html").expect(404, { message: "Route not found" })
  ));
  await request(createApp()).get("/").expect(404, { message: "Route not found" });
});
