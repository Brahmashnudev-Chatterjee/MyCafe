import "dotenv/config";
import { existsSync } from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { validateEnvironment } from "./config/env.js";
import { initSockets } from "./sockets/socket.js";
import { ensureDefaultOffers } from "./config/seedOffers.js";

const render = process.env.RENDER === "true";
if (render && !process.env.CLIENT_URL && process.env.RENDER_EXTERNAL_URL) {
  process.env.CLIENT_URL = process.env.RENDER_EXTERNAL_URL;
}
validateEnvironment();

let clientDist;
if (process.env.SERVE_CLIENT === "true") {
  const clientBuild = new URL("../../client/dist/", import.meta.url);
  if (!existsSync(new URL("index.html", clientBuild))) {
    throw new Error("Client build is missing. Run npm run build --workspace client before starting with SERVE_CLIENT=true.");
  }
  clientDist = fileURLToPath(clientBuild);
}
await connectDatabase();
await ensureDefaultOffers();

const app = createApp({ clientDist });
const server = http.createServer(app);
initSockets(server);
const port = Number(process.env.PORT || 5000);
server.listen(port, render ? "0.0.0.0" : undefined, () => console.log(`Café Rasa listening on port ${port}`));
