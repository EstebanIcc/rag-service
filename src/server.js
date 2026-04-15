import "dotenv/config";

import { buildApp } from "./app.js";
import { getConfig } from "./config.js";

const cfg = getConfig();
const app = buildApp();

const port = Number(process.env.PORT || cfg.port);
app.listen(port, cfg.host, () => {
  // eslint-disable-next-line no-console
  console.log(`RAG servicio (Node) http://${cfg.host}:${port}`);
});
