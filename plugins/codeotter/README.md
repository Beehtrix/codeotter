# CodeOtter Plugin (MCP · Claude Code · OpenAI Codex)

Connect CodeOtter's dual-engine AI code reviews, calibrated quality & blast-radius scoring, outside-caller tracing, and pre-merge safety gates directly into Claude Code, OpenAI Codex, or any MCP-compatible client.

## Claude Code

```bash
/plugin marketplace add dharmeshgurnani/CodeOtter
/plugin install codeotter@codeotter
```

Includes:
- **MCP server** (`codeotter` via stdio, or proxy a team server with `CODEOTTER_URL` + `CODEOTTER_TOKEN`)
- **Skills**: `codeotter-review`, `codeotter-gates`, `codeotter-fix`
- **Slash commands**: `/codeotter:review`, `/codeotter:gates`, `/codeotter:blast-radius`, `/codeotter:fix`
- **Subagent**: `codeotter-reviewer` (read-only isolated review pass)
- **Opt-in Pre-PR Hook**: set `CODEOTTER_GATE_ON_PR=1` to automatically run `codeotter ci --fail-on-gate` before `gh pr create`

## OpenAI Codex

```bash
codex plugin marketplace add dharmeshgurnani/CodeOtter
```

Or connect directly via MCP in `~/.codex/config.toml`:

```toml
[mcp_servers.codeotter]
command = "npx"
args = ["-y", "codeotter", "mcp"]
```

## Remote Self-Hosted CodeOtter Server (Streamable HTTP)

Every CodeOtter server exposes a stateless Streamable HTTP MCP endpoint at `POST /mcp` (scoped with optional `?org=<org>` and authenticated via `Authorization: Bearer <token>`):

```json
{
  "mcpServers": {
    "codeotter": {
      "type": "http",
      "url": "https://codeotter.example.com/mcp?org=acme",
      "headers": {
        "Authorization": "Bearer ${CODEOTTER_TOKEN}"
      }
    }
  }
}
```

Or proxy a remote server over stdio from any client:

```bash
CODEOTTER_URL=https://codeotter.example.com CODEOTTER_ORG=acme CODEOTTER_TOKEN=... codeotter mcp
```
