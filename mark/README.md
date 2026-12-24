# Mark AI

A personal assistant you talk to in Tamil, Tanglish or English. Mark understands an instruction, picks a tool, asks you before anything risky, does it, checks the result, and tells you what really happened.

It is separate from the Hazpo ERP in this repository. They share no code and no database.

| Folder | What it is |
|---|---|
| `backend/` | FastAPI server: sign-in, the AI brain, 37 tools, WhatsApp, Telegram, Google, Twilio, voice. PostgreSQL with Alembic migrations |
| `frontend/` | The website: React, Tailwind, Framer Motion. 10 pages |
| `agent/` | The desktop agent you install on your own computer. It opens pages and apps, takes screenshots, clicks, types and handles files, only as far as you allow |
| `e2e/` | One script that checks everything together in a real browser |
| `docs/` | [Connecting accounts](docs/INTEGRATIONS.md) and [putting it online](docs/DEPLOY.md) |

```
backend/app/main.py        starts the server          backend/app/models.py     database tables
backend/app/brain.py       runs one instruction       backend/app/tools/        what Mark can do
backend/app/api/           HTTP and WebSocket routes  backend/app/services/     OpenAI, WhatsApp, Telegram, Google, Twilio
backend/app/workers.py     reminders, Telegram        backend/alembic/          migrations
frontend/src/pages/        the 10 pages               frontend/src/lib/         live connection, voice, sign-in
agent/mark_agent/          browser, desktop, files, connection to the server
```

## Run it on your computer

You need Python 3.12 or newer, Node.js 22, PostgreSQL 16 and an [OpenAI API key](https://platform.openai.com/api-keys) with billing turned on.

**1. Database**

```bash
sudo -u postgres psql -c "CREATE ROLE mark LOGIN PASSWORD 'mark_dev_password'" -c "CREATE DATABASE mark OWNER mark"
```

**2. Backend**

```bash
cd mark/backend
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                              # then fill in SECRET_KEY, ENCRYPTION_KEY and OPENAI_API_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Or, with Docker, do steps 1 and 2 together: fill in `backend/.env`, then run `docker compose up --build` in `mark/`.

**3. Website**

```bash
cd mark/frontend
npm install
npm run dev
```

Open http://localhost:5173 and create your account. The first person can always register. After that, registration is closed unless `ALLOW_REGISTRATION=true`.

**4. Desktop agent** (on the computer Mark should control)

```bash
cd mark/agent
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
python -m mark_agent pair --server http://localhost:8000   # code from the website: Connected apps → Pair a computer
python -m mark_agent run
```

At first only the browser is allowed. You allow the rest on that computer; the server can't:

```bash
python -m mark_agent status
python -m mark_agent allow screenshot
python -m mark_agent allow input
python -m mark_agent allow apps
python -m mark_agent allow files --folder ~/Documents
```

macOS also asks for Screen Recording and Accessibility permission. Linux needs `sudo apt install python3-tk xclip` and an X11 session, because Wayland blocks this kind of control. To add applications, edit `apps` in `~/.mark/config.json`.

## Try

“Open Instagram”, “Search Google for textile news”, “Read my latest Gmail”, “Create a meeting tomorrow at 10”, “Take a screenshot”, “Send Anand a WhatsApp message”, “Call Anand”, “என்னோட தமிழ்ல பேசு”.

## Safety

- API keys stay on the server. Tokens of connected apps are encrypted in the database.
- Messages, emails, calls, risky web buttons, and changes to files always wait for your approval, showing the exact text and person. No answer within two minutes means no.
- The agent enforces its own permissions. It refuses passwords, card fields, addresses inside your network, and automation of WhatsApp Web.
- **Done** means the result was checked. **Not confirmed** means it was started but could not be checked.
- Everything is recorded in the audit log (Profile & security).

## Limits you should know

- **WhatsApp** works only through a WhatsApp *Business* number. A free-form message reaches someone only within 24 hours of their last message to you. After that, WhatsApp requires an approved template.
- **Your own calls** (phone, WhatsApp, Telegram): Mark opens the right screen and you press Call. He can't know whether the call went through, and says so. Only AI calls through Twilio have a verified status.
- **“Hey Mark”** needs the website open in a tab with the microphone on. What the microphone hears is sent to OpenAI to be turned into text.
- **A phone** can't be controlled. The website works on it, but the agent is only for Windows, macOS and Linux.

## Tests

```bash
sudo -u postgres psql -c "CREATE DATABASE mark_test OWNER mark" -c "CREATE DATABASE mark_e2e OWNER mark"

cd mark/backend && pip install -r requirements-dev.txt && python -m pytest
cd mark/agent && pip install pytest pytest-asyncio && python -m pytest
cd mark/frontend && npm run lint && npm run build

# Everything together. Needs the backend and agent packages in one environment, and an empty mark_e2e database.
cd mark && E2E_DATABASE_URL=postgresql+psycopg://mark:mark_dev_password@localhost:5432/mark_e2e python e2e/run.py screenshots
```

The tests use a stand-in for OpenAI and never contact outside services. API routes are listed at `/api/docs` on the backend.
