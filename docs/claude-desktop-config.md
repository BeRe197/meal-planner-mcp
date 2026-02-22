# Claude Desktop — MCP Configuration

This guide explains how to connect Claude Desktop to the Meal Planner MCP server.

## Prerequisites

- The meal-planner stack is running (`docker compose up --build`)
- You know the IP address of the machine running the stack (e.g. your Raspberry Pi)
- You have trusted the self-signed certificate (see [Trusting the Certificate](#trusting-the-certificate) below)

## Configuration

Add the following to your Claude Desktop config file.

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "meal-planner": {
      "transport": "sse",
      "url": "https://<pi-local-ip>/api/mcp"
    }
  }
}
```

Replace `<pi-local-ip>` with your Raspberry Pi's local IP address (e.g. `192.168.1.100`).

## Trusting the Certificate

The stack uses a self-signed TLS certificate. Claude Desktop (and your browser) must trust it before the HTTPS connection will succeed.

**Step 1 — Extract the certificate from the running stack:**

```bash
make get-cert
# saves selfsigned.crt to the current directory
```

**Step 2 — Install it as a trusted root:**

### macOS

1. Double-click `selfsigned.crt` — Keychain Access opens
2. Find the certificate → double-click → expand **Trust**
3. Set **"When using this certificate"** to **Always Trust**
4. Restart Claude Desktop

### Windows

1. Double-click `selfsigned.crt` → **Install Certificate**
2. Store location: **Local Machine** → **Place all certificates in the following store** → **Trusted Root Certification Authorities**
3. Restart Claude Desktop

### Linux

```bash
sudo cp selfsigned.crt /usr/local/share/ca-certificates/meal-planner.crt
sudo update-ca-certificates
```

## Available Tools

| Tool | Description |
|------|-------------|
| `get_all_recipes` | List all active recipes with ratings and last-cooked date |
| `get_recipe_details` | Full recipe details including ingredients and all ratings |
| `get_meal_history` | Past N weeks of meal plans with recipes and ratings |
| `get_rating_summary` | All recipes ranked by average rating with recent comments |
| `search_recipes` | Search by name, tags, and/or max total time |
| `get_preferences_summary` | Top-rated, low-rated, tag frequency, cook frequency |
| `create_meal_plan` | Create a new weekly meal plan |
| `add_recipe` | Add a new recipe (ingredients auto-created if missing) |

## Available Resources

| URI | Description |
|-----|-------------|
| `preferences://summary` | Preferences summary as readable text |
| `recipes://all` | Compact list of all active recipes |

## Example prompts

- "What recipes have we liked the most this year?"
- "Plan meals for next week. Avoid anything we've rated below 3. Make sure to include some quick weeknight options."
- "Add a new recipe for pasta carbonara."
- "Show me what we ate last month and how we rated it."
- "Generate a shopping list for next week's meal plan."

## Troubleshooting

**Connection refused / SSL error**: Make sure the stack is running, the certificate is trusted, and port 443 is reachable. Test with:
`curl -k https://<pi-local-ip>/api/health`
(The `-k` flag bypasses cert checking — once you trust the cert, remove it.)

**SSE timeout**: The nginx config sets a 3600-second read timeout for the MCP endpoint, so long-running sessions should be stable. If you see frequent disconnects, check that no intermediate proxy is capping the timeout.

**Recipe not found**: UUIDs are case-sensitive. Use the exact `id` returned by `get_all_recipes` or `search_recipes`.
