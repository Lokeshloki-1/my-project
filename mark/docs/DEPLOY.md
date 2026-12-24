# Putting Mark online

You deploy two things: the website to Netlify, and the backend to a host that runs a Docker container all the time (a small VPS, Render, Railway, Fly.io…). Netlify can't run the backend, because it must stay on and hold live connections.

## The quick way: Render

In Render choose New → Blueprint, pick this repository, set the branch, and set the Blueprint path to `mark/render.yaml`. It creates the database and the backend with every variable below, and asks only for `OPENAI_API_KEY` and `FRONTEND_ORIGINS` (the website's address). The file explains the free plans' limits. Then go to step 3.

## 1. Database

Create a PostgreSQL 16 database, preferably with daily backups. Copy its address. `postgres://` and `postgresql://` both work.

## 2. Backend

Deploy `mark/backend` with its `Dockerfile`. It updates the database on every start.

- Run **exactly one** instance, with no autoscaling and no sleeping. Live connections and approvals are kept in memory.
- WebSockets must be allowed. Health check: `/api/health`.
- Set these variables:

| Variable | Value |
|---|---|
| `SECRET_KEY`, `ENCRYPTION_KEY` | New values, made with the commands in `.env.example`. Keep a safe copy of both |
| `DATABASE_URL` | From step 1 |
| `OPENAI_API_KEY` | Your key |
| `PUBLIC_URL` | The backend's own address, e.g. `https://mark-api.example.com` |
| `FRONTEND_ORIGINS` | The website's address, e.g. `https://mark.example.com` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Only for Gmail and Calendar |

The image trusts `X-Forwarded-For` and `X-Forwarded-Proto` only from private networks, where a host's own proxy normally is. If every visitor has the same address in the audit log, set `FORWARDED_ALLOW_IPS` to your proxy's address range.

On your own VPS, [Caddy](https://caddyserver.com) gives you HTTPS with one line: `mark-api.example.com { reverse_proxy 127.0.0.1:8000 }`.

## 3. Website on Netlify

1. Add new site → import this repository.
2. Base directory: `mark/frontend`. The rest comes from `netlify.toml`.
3. Add the variable `VITE_API_URL` = the backend's https address, then deploy. It is read while building, so deploy again if you change it.

The website talks to the backend directly, because Netlify can't forward WebSockets.

## 4. After deploying

1. Open the website **straight away** and create your account. The first person to register gets in; then registration closes.
2. Connect your accounts ([guide](INTEGRATIONS.md)) and update the Google redirect URI to the new address.
3. Pair your computer: `python -m mark_agent pair --server https://mark-api.example.com`.

If you ever lose `ENCRYPTION_KEY`, connected accounts must be connected again. Changing `SECRET_KEY` signs everyone out.
