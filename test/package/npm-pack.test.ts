// The npm package: pack it, install the tarball the way `npx codeotter` does, and drive the installed copy on this Node.
// Node refuses to strip types under node_modules, so only an installed copy proves bin/codeotter.mjs does its job.
// Needs the npm registry (the tarball's own dependencies are installed); run it with `pnpm test:pack`.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, posix, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { name: string; version: string };

test('npm package: tarball contents, install, and the launcher on this Node', async (ctx) => {
  const temp = mkdtempSync(join(tmpdir(), 'codeotter-pack-'));
  try {
    const run = (command: string, args: string[], options: { cwd: string; env?: NodeJS.ProcessEnv; input?: string }) =>
      spawnSync(command, args, { encoding: 'utf8', timeout: 180000, ...options });

    // 1. Tarball contents: the launcher, core/ and tui/, nothing from web/, test/ or assets/, and under 2 MB unpacked.
    const packDir = join(temp, 'pack');
    mkdirSync(packDir);
    const packed = run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', packDir], { cwd: ROOT });
    assert.equal(packed.status, 0, `npm pack failed: ${packed.stderr}`);
    const [pack] = JSON.parse(packed.stdout) as { filename: string; unpackedSize: number; files: { path: string }[] }[];
    const paths = pack.files.map((file) => file.path);
    assert.deepEqual(
      paths.filter((path) => !/^(package\.json|LICENSE|README\.md|bin\/codeotter\.mjs|core\/.+|tui\/.+)$/.test(path)),
      [],
      'only the launcher, core/ and tui/ ship, plus the files npm always adds',
    );
    for (const path of ['bin/codeotter.mjs', 'tui/codeotter.ts', 'tui/assets/favicon.json', 'core/mcp.ts', 'core/models.json', 'core/showcase.json', 'core/runtimes/codereviewer/serve.py']) {
      assert.ok(paths.includes(path), `${path} is in the tarball`);
    }
    assert.ok(paths.some((path) => /^core\/pb_migrations\/.+\.js$/.test(path)), 'the PocketBase migrations are in the tarball');
    assert.ok(pack.unpackedSize < 2 * 1024 * 1024, `unpacked size ${pack.unpackedSize} B is under 2 MB`);
    // A file added to core/ or tui/ that imports from outside them would only fail at run time, on the command that loads it.
    const dangling: string[] = [];
    for (const path of paths.filter((entry) => entry.endsWith('.ts'))) {
      for (const [, specifier] of readFileSync(join(ROOT, path), 'utf8').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) {
        if (!paths.includes(posix.join(posix.dirname(path), specifier))) dangling.push(`${path} imports ${specifier}`);
      }
    }
    assert.deepEqual(dangling, [], 'every relative import resolves to a file in the tarball');
    ctx.diagnostic(`Tarball: ${paths.length} files, ${pack.unpackedSize} B unpacked, launcher + core/ + tui/ only, imports resolve.`);

    // 2. Install it into an empty project, as `npx` does: the code lands under node_modules.
    const app = join(temp, 'app');
    mkdirSync(app);
    writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'codeotter-pack-test', private: true }));
    const install = run('npm', ['install', join(packDir, pack.filename), '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: app });
    assert.equal(install.status, 0, `npm install failed: ${install.stderr}`);
    const bin = join(app, 'node_modules', '.bin', manifest.name);
    assert.ok(existsSync(bin), 'the codeotter bin is linked');

    const home = join(temp, 'home');
    mkdirSync(home);
    const env: NodeJS.ProcessEnv = { ...process.env, CODEOTTER_HOME: home, CODEOTTER_UPDATE_CHECK: '0' };
    for (const name of ['CODEOTTER_URL', 'CODEOTTER_ORG', 'CODEOTTER_TOKEN']) delete env[name];

    // The GitHub CLI installed but logged out, first on PATH, with REPO unset: what a first-time visitor has. It logs each start
    // and prints the hint the real one prints. A local review and `codeotter mcp` need no GitHub, so nothing may start it, and
    // nothing they print may read like an error. The npm package has no web/dist, so a serveStatic error would show here too.
    // The stand-in is a shell script: skipped on Windows (CI runs ubuntu only).
    const noise = /gh auth login|GH_TOKEN|serveStatic/;
    const ghLog = join(temp, 'gh-calls.log');
    const fakeGh = process.platform !== 'win32';
    delete env.REPO;
    if (fakeGh) {
      const fakeBin = join(temp, 'fake-bin');
      mkdirSync(fakeBin);
      writeFileSync(join(fakeBin, 'gh'), `#!/bin/sh\necho "$@" >> "${ghLog}"\necho 'To get started with GitHub CLI, please run:  gh auth login' >&2\nexit 4\n`);
      chmodSync(join(fakeBin, 'gh'), 0o755);
      env.PATH = `${fakeBin}${delimiter}${env.PATH ?? ''}`;
    }

    // Control: Node alone cannot run the same file from node_modules. This is why the package ships a launcher.
    const direct = run(process.execPath, [join(app, 'node_modules', manifest.name, 'tui', 'codeotter.ts'), '--version'], { cwd: temp, env });
    assert.notEqual(direct.status, 0, 'running the .ts directly from node_modules fails');
    assert.match(direct.stderr, /ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING/);

    // 3. The launcher runs it anyway, quietly.
    const version = run(process.execPath, [bin, '--version'], { cwd: temp, env });
    assert.equal(version.status, 0, `--version failed: ${version.stderr}`);
    assert.equal(version.stdout.trim(), `codeotter v${manifest.version}`);
    assert.doesNotMatch(version.stderr, /ExperimentalWarning/, '--version prints no experimental warning');
    ctx.diagnostic(`Installed under node_modules on Node ${process.version}: --version prints codeotter v${manifest.version}; direct .ts is refused.`);

    // 4. An MCP session over stdio in a git repository with one changed file, with the CODEOTTER_* variables unset
    // and then set to the literal text Claude Code passes for a variable the user never set.
    const repo = join(temp, 'repo');
    mkdirSync(repo);
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=CodeOtter Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, stdio: 'ignore' });
    git('init', '-q');
    writeFileSync(join(repo, 'math.ts'), 'export function add(a: number, b: number) {\n  return a + b;\n}\n');
    git('add', 'math.ts');
    git('commit', '-q', '-m', 'add');
    writeFileSync(join(repo, 'math.ts'), 'export function add(a: number, b: number) {\n  return a + b + 1;\n}\n');

    const session = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'npm-pack-test', version: '1' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'codeotter_blast_radius', arguments: {} } },
    ].map((message) => JSON.stringify(message)).join('\n') + '\n';
    const unexpanded = { CODEOTTER_URL: '${CODEOTTER_URL}', CODEOTTER_ORG: '${CODEOTTER_ORG}', CODEOTTER_TOKEN: '${CODEOTTER_TOKEN}' };
    for (const [label, vars] of [['unset variables', {}], ['unexpanded ${NAME} placeholders', unexpanded]] as const) {
      const mcp = run(process.execPath, [bin, 'mcp'], { cwd: repo, env: { ...env, ...vars }, input: session });
      assert.equal(mcp.status, 0, `${label}: MCP server exited ${mcp.status}: ${mcp.stderr}`);
      const replies = mcp.stdout.trim().split('\n').map((line) => JSON.parse(line));
      assert.equal(replies.length, 3, `${label}: stdout holds only the three JSON-RPC replies (the notification gets none)`);
      for (const reply of replies) assert.equal(reply.jsonrpc, '2.0', `${label}: stdout is JSON-RPC only`);
      assert.deepEqual(replies.map((reply) => reply.id), [1, 2, 3]);
      assert.equal(replies[0].result.serverInfo.name, 'codeotter-mcp');
      assert.equal(replies[0].result.serverInfo.version, manifest.version, `${label}: serverInfo reports the package version`);
      assert.equal(replies[1].result.tools.length, 6, `${label}: tools/list returns the six local tools`);
      const blast = JSON.parse(replies[2].result.content[0].text);
      assert.equal(blast.empty, false, `${label}: blast radius sees the working-tree change`);
      assert.equal(blast.files.length, 1);
      assert.equal(blast.blast.files, 1);
      assert.doesNotMatch(mcp.stderr, /ExperimentalWarning/, `${label}: stderr has no experimental warning`);
      assert.doesNotMatch(mcp.stderr, noise, `${label}: stderr has no gh login hint and no serveStatic error`);
    }
    ctx.diagnostic('Installed MCP server answers initialize, tools/list and a blast-radius call with variables unset and with unexpanded placeholders.');

    // 5. With CODEOTTER_HOME unset, a review keeps its data in ~/.codeotter and writes nothing into the package folder:
    // npx replaces that folder on every update and `sudo npm install -g` leaves it read-only.
    const pkg = join(app, 'node_modules', manifest.name);
    const user = join(temp, 'user');
    mkdirSync(user);
    const before = readdirSync(pkg, { recursive: true }).sort();
    const readOnly = process.platform !== 'win32' && process.getuid?.() !== 0;
    if (readOnly) chmodSync(pkg, 0o555);
    try {
      const { CODEOTTER_HOME: _home, ...userEnv } = env;
      const reviewSession = [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'npm-pack-test', version: '1' } } },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'codeotter_review_local', arguments: {} } },
      ].map((message) => JSON.stringify(message)).join('\n') + '\n';
      const model = { LLM_BASE_URL: 'http://127.0.0.1:9/v1', LLM_MODEL: 'pack-test', LLM_API_KEY: 'pack-test' };
      const review = run(process.execPath, [bin, 'mcp'], { cwd: repo, env: { ...userEnv, ...model, HOME: user, USERPROFILE: user }, input: reviewSession });
      assert.equal(review.status, 0, `review: MCP server exited ${review.status}: ${review.stderr}`);
      assert.doesNotMatch(review.stderr, noise, 'review: stderr has no gh login hint and no serveStatic error');
      const result = JSON.parse(review.stdout.trim().split('\n')[1]).result;
      assert.doesNotMatch(result.content[0].text, /EACCES|EROFS|EPERM|permission denied/i, 'a review does not need a writable package folder');
      assert.ok(existsSync(join(user, '.codeotter', 'scores')), 'review data lives in ~/.codeotter');
    } finally {
      if (readOnly) chmodSync(pkg, 0o755);
    }
    assert.deepEqual(readdirSync(pkg, { recursive: true }).sort(), before, 'nothing is written into the installed package folder');
    ctx.diagnostic(`With CODEOTTER_HOME unset, a review writes to ~/.codeotter only${readOnly ? ', with the package folder read-only' : ''}.`);

    // 6. The command a first-time visitor types: a review of the working tree, against a model server that is not running.
    // The review fails (nothing listens on port 9) but says so alone: no gh hint, no serveStatic error. Neither the exit code nor
    // the failure text is asserted. The banner on stdout shows the run got as far as the review, where those lines used to appear.
    const local = run(process.execPath, [bin, 'review', '--provider', 'ollama', '--base-url', 'http://127.0.0.1:9/v1'], { cwd: repo, env });
    assert.match(local.stdout, /Analyzing working tree changes/, `the review started: ${local.stderr}`);
    assert.doesNotMatch(local.stderr, noise, 'local review: stderr has no gh login hint and no serveStatic error');
    if (fakeGh) assert.equal(existsSync(ghLog), false, `no command above started gh: ${existsSync(ghLog) ? readFileSync(ghLog, 'utf8') : ''}`);
    ctx.diagnostic(`MCP and a local review print no gh login hint or serveStatic error${fakeGh ? ' and never start gh' : ''}.`);
  } finally {
    assert.equal(dirname(temp), resolve(tmpdir()));
    rmSync(temp, { recursive: true, force: true });
  }
});
