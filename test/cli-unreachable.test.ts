// A model server that does not answer, and OLLAMA_HOST in Ollama's own format (COD-1233, COD-1234). `codeotter review --provider ollama`
// with Ollama not running printed "Review failed: fetch failed", and OLLAMA_HOST=127.0.0.1:11434 (how Ollama reads it) broke the request URL.
// N1, N2: the base URL the CLI builds from OLLAMA_HOST and the path a request takes. E1, E2: the real CLI against a port that refuses
// connections, in a throwaway home and repository, with an environment that carries no provider key. Nothing here leaves the machine.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const listen = async (server: ReturnType<typeof createServer>): Promise<number> => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  return (server.address() as AddressInfo).port;
};
const close = (server: ReturnType<typeof createServer>) => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });

test("CLI: an unreachable model server names the address, and OLLAMA_HOST takes Ollama's format", async (ctx) => {
  const cli = fileURLToPath(new URL("../tui/codeotter.ts", import.meta.url));
  const temp = mkdtempSync(join(tmpdir(), "codeotter-unreachable-"));
  const hadHost = Object.hasOwn(process.env, "OLLAMA_HOST");
  const savedHost = process.env.OLLAMA_HOST;
  try {
    const home = join(temp, "home"); // empty: no .env, no config.json
    const repo = join(temp, "repo");
    mkdirSync(home);
    mkdirSync(repo);
    // tui/codeotter.ts loads $CODEOTTER_HOME/.env (else the working directory's .env) when it is imported: point it at an empty folder first.
    Object.assign(process.env, { CODEOTTER_HOME: home, CODEOTTER_UPDATE_CHECK: "0", PB_URL: "" });
    const { requestLlm, resolveModelConfig } = await import("../tui/codeotter.ts");

    // N1: what OLLAMA_HOST becomes. Ollama reads host[:port] with or without a scheme and no /v1; the CLI needs the OpenAI-compatible base URL.
    const baseUrlFor = (host: string | undefined, flags: { baseUrl?: string } = {}): string => {
      if (host === undefined) delete process.env.OLLAMA_HOST;
      else process.env.OLLAMA_HOST = host;
      return resolveModelConfig({ provider: "ollama", ...flags }).baseUrl;
    };
    const table: [string | undefined, string][] = [
      [undefined, "http://localhost:11434/v1"],
      ["", "http://localhost:11434/v1"],
      ["127.0.0.1:11434", "http://127.0.0.1:11434/v1"],
      ["http://127.0.0.1:11434", "http://127.0.0.1:11434/v1"],
      ["http://127.0.0.1:11434/v1", "http://127.0.0.1:11434/v1"],
      ["0.0.0.0", "http://127.0.0.1:11434/v1"],
      ["0.0.0.0:8080", "http://127.0.0.1:8080/v1"],
      ["localhost", "http://localhost:11434/v1"],
      ["https://ollama.example.com", "https://ollama.example.com/v1"],
      // Beyond the plan's table: trimmed, trailing slash, a port that URL would drop, IPv6, a scheme with no port (80), a bind address with a scheme.
      ["  127.0.0.1:11434 \n", "http://127.0.0.1:11434/v1"],
      ["http://127.0.0.1:11434/", "http://127.0.0.1:11434/v1"],
      ["myserver:80", "http://myserver/v1"],
      ["[::1]", "http://[::1]:11434/v1"],
      ["[::1]:8080", "http://[::1]:8080/v1"],
      ["http://ollama.internal", "http://ollama.internal/v1"],
      ["http://0.0.0.0:9000", "http://127.0.0.1:9000/v1"],
      // Not a URL: unchanged, so fetch names the value in its own error.
      ["not a url", "not a url"],
    ];
    const wrong = table.flatMap(([host, want]) => { const got = baseUrlFor(host, {}); return got === want ? [] : [`OLLAMA_HOST=${JSON.stringify(host)}: expected ${want}, got ${got}`]; });
    assert.deepEqual(wrong, [], "OLLAMA_HOST read wrongly:\n" + wrong.join("\n"));
    assert.equal(baseUrlFor("0.0.0.0", { baseUrl: "http://10.0.0.5:11434/v1" }), "http://10.0.0.5:11434/v1", "--base-url wins over OLLAMA_HOST");
    ctx.diagnostic(`N1: ${table.length} OLLAMA_HOST values give the expected base URL; --base-url still wins`);

    // N2: a request built from either form reaches /v1/chat/completions (a stand-in server writes down what it was asked for).
    const seen: string[] = [];
    const server = createServer((req, res) => {
      seen.push(req.url ?? "");
      req.resume();
      req.on("end", () => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
      });
    });
    const livePort = await listen(server);
    try {
      for (const host of [`127.0.0.1:${livePort}`, `http://127.0.0.1:${livePort}`]) {
        process.env.OLLAMA_HOST = host;
        assert.equal(await requestLlm("hello", resolveModelConfig({ provider: "ollama" })), "ok", `OLLAMA_HOST=${host}: the answer`);
      }
    } finally {
      await close(server);
    }
    assert.deepEqual(seen, ["/v1/chat/completions", "/v1/chat/completions"], "both forms of OLLAMA_HOST reach /v1/chat/completions");
    ctx.diagnostic("N2: OLLAMA_HOST with and without a scheme both send the request to /v1/chat/completions and get the answer");

    // E1, E2: the real CLI, one unstaged change, a port that refuses connections (listen on port 0, read the port, close it; not port 1,
    // which fetch blocks as "bad port" before it connects). Only what the child needs: no provider key, LLM_*, TYPESAFE_API_KEY or
    // CODEOTTER_URL can come in from the machine running the test.
    const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    git("init", "-b", "main");
    git("config", "core.autocrlf", "false");
    git("config", "user.email", "test@example.test");
    git("config", "user.name", "Test");
    git("config", "commit.gpgsign", "false");
    writeFileSync(join(repo, "app.js"), "const value = 1;\n");
    git("add", ".");
    git("commit", "-m", "initial");
    writeFileSync(join(repo, "app.js"), "const value = 2;\n");
    const probe = createServer();
    const port = await listen(probe);
    await close(probe);
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: temp, USERPROFILE: temp,
      CODEOTTER_HOME: home, CODEOTTER_CONNECTION_FILE: join(temp, "connection.json"), CODEOTTER_UPDATE_CHECK: "0", PB_URL: "",
      OLLAMA_HOST: `127.0.0.1:${port}`,
    };
    const review = (...args: string[]) => spawnSync(process.execPath, [cli, "review", ...args], { cwd: repo, env, encoding: "utf8", timeout: 60000 });

    const e1 = review("--provider", "ollama");
    assert.equal(e1.status, 1, `E1: exit code (stderr: ${e1.stderr})`);
    for (const part of [`Cannot connect to Ollama (local) at http://127.0.0.1:${port}/v1: connection refused.`, 'Start it with "ollama serve"', "OLLAMA_HOST=<host>:<port>", "--base-url http://<host>:<port>/v1"]) {
      assert.ok(e1.stderr.includes(part), `E1: stderr has ${part}, got: ${e1.stderr}`);
    }
    assert.doesNotMatch(e1.stderr, /fetch failed/, "E1: the bare fetch failed is gone");
    ctx.diagnostic(`E1: review --provider ollama with OLLAMA_HOST=127.0.0.1:${port} (nothing listening) exits 1 and names the address, "ollama serve" and OLLAMA_HOST`);

    const e2 = review("--provider", "openai", "--key", "test", "--base-url", `http://127.0.0.1:${port}/v1`);
    assert.equal(e2.status, 1, `E2: exit code (stderr: ${e2.stderr})`);
    assert.ok(e2.stderr.includes(`Cannot connect to OpenAI (ChatGPT) at http://127.0.0.1:${port}/v1: connection refused. Start the model server, or check the base URL.`), `E2: stderr, got: ${e2.stderr}`);
    assert.doesNotMatch(e2.stderr, /fetch failed|OLLAMA_HOST/, "E2: no fetch failed, and no Ollama advice for another provider");
    ctx.diagnostic("E2: review --provider openai against a refusing port exits 1, names the provider and the base URL, and gives no OLLAMA_HOST advice");
  } finally {
    if (hadHost) process.env.OLLAMA_HOST = savedHost;
    else delete process.env.OLLAMA_HOST;
    rmSync(temp, { recursive: true, force: true });
  }
});
