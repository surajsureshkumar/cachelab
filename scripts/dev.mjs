// Runs `next dev` and deletes Turbopack's dev cache when it stops.
//
// Turbopack saves a dev cache to .next/dev/cache/turbopack so the next start is
// faster. A cache left behind by a crash or an older project location can be
// corrupted, which makes the dev server panic and run out of memory. Clearing it
// on every stop means each `npm run dev` starts clean (the first compile is a
// little slower).
//
// This wrapper is the parent process, so the cleanup also runs when `next dev`
// crashes. It is skipped only if this wrapper itself is force-killed.
//
// Usage: npm run dev [-- next dev options], e.g. npm run dev -- --port 3001
// To keep the cache: npm run dev:keep-cache

import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const cacheDir = path.join(process.cwd(), ".next", "dev", "cache", "turbopack");

const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], { stdio: "inherit" });

// Ctrl+C reaches both processes. Let `next dev` shut down first; this wrapper
// stays alive to clean up after it exits. Other stop signals are passed on.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (child.exitCode === null && signal !== "SIGINT") child.kill(signal);
  });
}

child.on("exit", (code, signal) => {
  try {
    rmSync(cacheDir, { recursive: true, force: true });
    console.log("\n✓ Cleared the Turbopack dev cache (.next/dev/cache/turbopack)");
  } catch (err) {
    console.error(`\nCould not clear the Turbopack dev cache: ${err.message}`);
  }
  process.exit(code ?? (signal ? 1 : 0));
});
