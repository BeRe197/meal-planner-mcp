# Security Policy

## Threat model

Meal Planner is designed for a **single household on a trusted local network**.
Keep the following in mind before deploying it:

- **No authentication.** The web UI, the REST API (`/api/*`) and the MCP
  endpoint (`/api/mcp`) are open to anyone who can reach the server. Do not
  expose the stack to the internet without adding your own access control in
  front of nginx (VPN, Tailscale, reverse proxy with auth, etc.).
- **Server-side image downloads.** Recipes can be created with an `image_url`,
  which the backend fetches. Anyone with access to the API can therefore make
  the server issue HTTP requests to arbitrary URLs, including hosts on your LAN.
- **Self-signed TLS.** The nginx container generates a self-signed certificate
  on first start. Clients must trust it explicitly (see the README).
- **Secrets.** Database credentials live in `.env`, which is git-ignored. Never
  commit it. Database backups created with `make backup` contain all your data
  and are git-ignored as well.

## Reporting a vulnerability

Please report security issues privately via GitHub's
[private vulnerability reporting](https://github.com/BeRe197/meal-planner-mcp/security/advisories/new)
rather than opening a public issue. Include steps to reproduce and the affected
version or commit. This is a hobby project maintained on a best-effort basis,
so please allow some time for a response.
