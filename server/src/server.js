import "dotenv/config";
import http from "node:http";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { validateEnvironment } from "./config/env.js";
import { initSockets } from "./sockets/socket.js";
import { ensureDefaultOffers } from "./config/seedOffers.js";

validateEnvironment();
await connectDatabase();
await ensureDefaultOffers();

const app = createApp();
const server = http.createServer(app);
initSockets(server);
const port = Number(process.env.PORT || 5000);
server.listen(port, () => console.log(`Café Rasa API listening on port ${port}`));
