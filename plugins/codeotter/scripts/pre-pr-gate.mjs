#!/usr/bin/env node
// Opt-in Claude Code PreToolUse hook: when CODEOTTER_GATE_ON_PR=1, runs CodeOtter CI merge gates before `gh pr create`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

if (process.env.CODEOTTER_GATE_ON_PR !== "1") process.exit(0);

let payload;
try {
  const input = readFileSync(0, "utf8").trim();
  payload = input ? JSON.parse(input) : null;
} catch {
  process.exit(0);
}

const cmd = String(payload?.tool_input?.command || "");
if (!/\bgh\s+pr\s+create\b/.test(cmd)) process.exit(0);

const BASE_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const baseMatch = /(?:--base|-B)\s+([A-Za-z0-9][A-Za-z0-9._/-]*)/.exec(cmd);
const envBase = process.env.CODEOTTER_BASE_BRANCH || "";
const base = baseMatch?.[1] || (BASE_RE.test(envBase) ? envBase : "main");
const minScore = Number(process.env.CODEOTTER_MIN_SCORE);
const args = ["-y", "codeotter", "ci", "--fail-on-gate", "--base", base];
if (Number.isFinite(minScore) && minScore >= 0 && minScore <= 100) {
  args.push("--min-score", String(Math.round(minScore)));
}

try {
  execFileSync("npx", args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 110_000 });
  process.exit(0);
} catch (err) {
  const out = [err?.stdout, err?.stderr].filter(Boolean).join("\n").trim();
  process.stderr.write(`CodeOtter pre-merge gate blocked PR creation (base: ${base}):\n${out || err?.message || "Gate check failed"}\n`);
  process.exit(2);
}
