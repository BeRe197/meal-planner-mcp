# Claude Desktop — MCP Configuration

This guide explains how to connect Claude Desktop to the Meal Planner MCP server.

## Prerequisites

- The meal-planner stack is running (`docker compose up --build`)
- You know the IP address or hostname of the machine running the stack (e.g. your Raspberry Pi)

## Configuration

Add the following to your Claude Desktop config file.

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "meal-planner": {
      "url": "http://<YOUR_HOST_IP>/api/mcp",
      "transport": "sse"
    }
  }
}
```

Replace `<YOUR_HOST_IP>` with the actual IP or hostname (e.g. `192.168.1.42` or `raspberrypi.local`).

If you are running the stack on the same machine as Claude Desktop, use `localhost`:

```json
{
  "mcpServers": {
    "meal-planner": {
      "url": "http://localhost/api/mcp",
      "transport": "sse"
    }
  }
}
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

**Connection refused**: Make sure the stack is running and the port 80 is reachable. Check with `curl http://<YOUR_HOST_IP>/api/health`.

**SSE timeout**: The nginx config sets a 3600-second read timeout for `/api/mcp`, so long-running sessions should be stable. If you see frequent disconnects, check that no intermediate proxy is capping the timeout.

**Recipe not found**: UUIDs are case-sensitive. Use the exact `id` returned by `get_all_recipes` or `search_recipes`.
