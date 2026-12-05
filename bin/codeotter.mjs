#!/usr/bin/env node
// The npm entry point (`npx codeotter`). Node refuses to strip types from .ts files under node_modules, so this
// launcher strips the package's own .ts files as they load, then runs tui/codeotter.ts. There is no build step:
// the sources stay .ts and `node tui/codeotter.ts` from a clone is unchanged.
import * as nodeModule from "node:module";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { registerHooks, stripTypeScriptTypes } = nodeModule;
if (typeof registerHooks !== "function" || typeof stripTypeScriptTypes !== "function") {
  console.error(`CodeOtter needs Node.js 22.18 or newer; this is ${process.version}.`);
  process.exit(1);
}

const root = new URL("../", import.meta.url).href;
const entry = new URL("../tui/codeotter.ts", import.meta.url);

// stripTypeScriptTypes warns once that it is experimental. MCP clients log stderr on every start, so drop that
// one warning; every other warning still reaches the listeners Node installed.
const warningListeners = process.listeners("warning");
process.removeAllListeners("warning");
process.on("warning", (warning) => {
  if (warning.name === "ExperimentalWarning" && warning.message.includes("stripTypeScriptTypes")) return;
  for (const listener of warningListeners) listener.call(process, warning);
});

registerHooks({
  load(url, context, nextLoad) {
    // Only this package's own .ts files. A nested node_modules/ is a dependency, left to Node.
    if (url.startsWith(root) && url.endsWith(".ts") && !url.slice(root.length).includes("node_modules/")) {
      // "strip" blanks the types in place, so line and column numbers in stack traces stay the source's.
      const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"), { mode: "strip", sourceUrl: url });
      return { format: "module", source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

// Installed from npm, the package folder is no place for data: npx replaces it on every update and a global install is
// often read-only (`sudo npm i -g`). Keep data in ~/.codeotter unless CODEOTTER_HOME names an installation.
if (!process.env.CODEOTTER_HOME?.trim()) process.env.CODEOTTER_HOME = join(homedir(), ".codeotter");

// tui/codeotter.ts and core/config.ts decide "am I the entry point" by comparing process.argv[1] with their own path.
process.argv[1] = fileURLToPath(entry);
await import(entry.href);
