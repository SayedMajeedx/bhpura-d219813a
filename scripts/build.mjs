import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Vite can load its config more than once (client and SSR). Both must compile the same identity.
const id = randomUUID();
const result = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], {
  stdio: "inherit",
  env: { ...process.env, BOUTQ_BUILD_ID: id },
});
if (result.error || result.status !== 0) {
  console.error("[build] Vite failed", result.error ?? result.signal ?? result.status);
  process.exit(result.status ?? 1);
}

const server = "dist/server/index.js";
const assets = "dist/client/assets";
const serverHasId = existsSync(server) && readFileSync(server, "utf8").includes(id);
const clientHasId =
  existsSync(assets) &&
  readdirSync(assets)
    .filter((file) => file.endsWith(".js"))
    .some((file) => readFileSync(join(assets, file), "utf8").includes(id));
if (!serverHasId || !clientHasId) {
  throw new Error("Release identity missing from the client or server bundle");
}
console.log(`[build] Client and server release identity verified: ${id}`);

// Preserve the existing output aliases used by the project's tooling.
for (const side of ["server", "client"]) {
  mkdirSync(`.output/${side}`, { recursive: true });
  cpSync(`dist/${side}`, `.output/${side}`, { recursive: true });
}
