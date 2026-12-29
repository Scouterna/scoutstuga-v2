import { resolve } from "node:path";
import { createApp } from "./app.ts";
import { loadConfig, loadDataConfig } from "./config.ts";
import { createDatabase } from "./database.ts";
import { createLogin } from "./login.ts";
import { createPhotoStore } from "./photos.ts";

const config = loadConfig();
const data = loadDataConfig();

const app = createApp({
  database: createDatabase(data.cosmos),
  photos: createPhotoStore(data.storage),
  login: createLogin(config),
  mapsApiKey: config.mapsApiKey,
  hideFromSearchEngines: config.hideFromSearchEngines,
  site: resolve(import.meta.dirname, "../../build"),
});

const server = app.listen(config.port, () => console.log(`Scoutstuga is running on port ${config.port}`));

// Finish what is in progress before stopping, so a restart or a new release doesn't cut anyone off.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
