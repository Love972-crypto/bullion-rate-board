# Bullion Rate Board

A local, PC-based gold and silver **rate board for a jewellery showroom**. Staff set the day's bullion rates in an admin panel; the system works out buy/sell rates for every purity (24K, 22K, 18K, 14K and silver), and a big customer-facing display screen updates live over WebSockets.

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.0-D71F00?logo=sqlalchemy&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-default-003B57?logo=sqlite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-optional-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-3-06B6D4?logo=tailwindcss&logoColor=white)

> This is an internal rate management and display system. It is **not** an exchange, a trading platform or an order-matching engine. It never places, changes or cancels trades.

---

## What problem it solves

A jewellery showroom changes its gold and silver rates several times a day. Each change affects many numbers: every karat, per gram and per 10 grams, buy and sell prices, with and without GST. Doing this by hand on a whiteboard or spreadsheet is slow and easy to get wrong, and customers cannot see when the rate was last updated.

Bullion Rate Board fixes this:

- The owner or manager enters **one 24K gold rate (per 10 g)** and **one silver rate (per kg)**, plus premiums, margins and spreads.
- The backend calculates **all purity rates, buy/sell rates and GST** with exact decimal maths.
- A **customer display page** (for a TV or second monitor) shows the new rates instantly, with small price charts.
- Every change is **saved in history and an audit log**, so you can always see who changed what and when.
- Staff can **lock a rate for a customer** for a limited time (a simple booking).

**Who uses it:** showroom owners/managers (admin panel) and walk-in customers (display screen).

---

## Features

| Feature | What it does |
| --- | --- |
| Admin login | Username/password login. Passwords are hashed with bcrypt; sessions use signed JWT tokens. Only `admin` role users can open admin pages. |
| Forced password change | The seeded admin is flagged "must change password" and the dashboard shows a warning until it is changed. |
| Manual rate update | Enter 24K gold per 10 g, silver per kg, premium, margin, buy spread, sell spread, GST on/off and %, validity minutes and notes. |
| Live preview | See every calculated rate before saving (`/api/rates/calculate-preview`). |
| Purity calculations | Gold rates for each active purity rule (default 24K = 1.000, 22K = 0.916, 18K = 0.750, 14K = 0.585), per 10 g and per gram. |
| Buy / sell / GST | Sell = market + margin + sell spread; Buy = market − buy spread; GST is added on the sell rate when enabled. |
| Silver rates | Silver per kg, per 10 g and per gram, with the same premium/margin/spread/GST logic. |
| Purity rules editor | Add, edit, reorder, enable/disable or delete karat rules from Settings. |
| Customer display | Public `/display` page with store title, gold and silver tables, "valid until" time, disclaimer, live status and candlestick charts. |
| Live updates | Rate changes are pushed over a WebSocket (`/ws/rates`); the display also refreshes every second as a fallback and reconnects automatically. |
| Price charts | Gold and silver candlestick charts built from saved rate snapshots (5-second buckets, last 72 candles). |
| Rate history | Paginated list of every rate snapshot, filterable by source (Manual, Mock API, Imported, Fyers). |
| CSV export | Download rate history as CSV. Text cells that could be read as spreadsheet formulas are escaped. |
| Rate locks (bookings) | Lock a per-gram rate for a customer for 1–1440 minutes. Locks can be completed or cancelled and expire automatically. |
| Audit log | Records logins, failed logins, logouts, password changes, rate updates, settings changes, purity rule changes, exports and booking events, with old/new values and client IP. |
| Store settings | Store name, display title, currency symbol, default validity, GST %, customer disclaimer, theme and feed options. |
| Mock feed (testing) | Optional background job that nudges the last rate up/down at a set interval. Only changes rates if **both** "enabled" and "auto apply" are on. |
| Fyers quote feed (optional) | Log in to a Fyers account, map gold/silver symbols, then preview or apply the latest traded price as the new base rate. Can also auto-apply on a timer. Quotes only – no trading. |
| PostgreSQL ready | SQLite by default; switch to PostgreSQL by changing `DATABASE_URL`. Alembic migrations are included. |

---

## How it works

```mermaid
flowchart LR
    A["Admin panel<br/>React + Vite"] -->|"REST + JWT"| B["FastAPI backend"]
    B --> C["Rate calculator<br/>purity, buy, sell, GST"]
    B --> D[("SQLite or PostgreSQL<br/>snapshots, locks, audit")]
    M["Mock feed loop"] --> B
    F["Fyers quotes API<br/>optional"] -->|"LTP x multiplier"| B
    B -->|"WebSocket /ws/rates"| E["Customer display<br/>/display"]
    E -->|"poll /api/display/*"| B
```

Step by step:

1. **Start-up.** `backend/app/main.py` creates any missing tables, seeds the default admin user, purity rules and settings (`app/bootstrap.py`), and starts two background loops: the mock feed and the Fyers feed. Both loops do nothing unless switched on in Settings.
2. **Admin signs in.** The React app posts to `/api/auth/login`, receives a JWT and keeps it in the browser's `localStorage`. Every admin request sends it as a `Bearer` token.
3. **Admin enters rates.** On the Rates page the admin fills the form. The app calls `/api/rates/calculate-preview` to show the full table without saving.
4. **Rates are saved.** `/api/rates/update` stores a new `RateSnapshot` row (snapshots are never overwritten, so history is automatic) and writes an audit log entry with the old and new values.
5. **Rates are calculated.** `app/services/calculations.py` turns the latest snapshot plus the active purity rules into the full response: for each karat, `purity rate = 24K rate × factor`, `market = purity rate + premium`, `sell = market + margin + sell spread`, `buy = market − buy spread`, and GST on the sell rate. All money is rounded half-up to 2 decimals using `Decimal`.
6. **Display updates.** The backend broadcasts the new payload to every connected WebSocket client. The `/display` page shows it at once and also polls `/api/display/current` and `/api/display/candles` every second, so it stays correct even if the socket drops.
7. **Optional feeds.** If the Fyers feed (or mock feed) is enabled with auto-apply, the loop creates a new snapshot from the latest quote on each interval, logs it, and broadcasts it – exactly like a manual update. Premiums, margins and spreads are carried over from the previous snapshot.
8. **Bookings and audit.** Rate locks are created, completed or cancelled from the Rate Locks page; any lock past its `valid_until` time is marked expired whenever locks are listed or changed. Everything is visible on the Audit page.

### Fyers login flow (optional)

1. Put your Fyers app credentials in `backend/.env` (or run `backend/setup_fyers.ps1`, which asks for them in the terminal and writes the file).
2. Restart the backend, open **Admin → Settings → Fyers Feed**, enter the gold/silver symbols and multipliers, and save.
3. Click **Open Login**. After you log in at Fyers, it redirects to `/api/integrations/fyers/callback`, which swaps the auth code for an access token and saves it to `backend/.fyers_access_token`.
4. Use **Preview Feed** to see the suggested rates, or **Apply Feed** to save them. The multipliers convert the quoted last traded price into "gold per 10 g" and "silver per kg".

---

## API overview

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/health` | public | Health check |
| `POST /api/auth/login` | public | Log in, get a JWT |
| `GET /api/auth/me` · `POST /api/auth/logout` · `POST /api/auth/change-password` | signed in | Current user, log out, change password |
| `GET /api/display/current` | public | Current calculated rates for the display |
| `GET /api/display/candles?metal=gold` | public | Candlestick data built from snapshots |
| `WS /ws/rates` | public (origin must be in `CORS_ORIGINS`) | Live rate updates |
| `GET /api/rates/current` | admin | Current rates |
| `POST /api/rates/calculate-preview` | admin | Calculate without saving |
| `POST /api/rates/update` | admin | Save new rates and broadcast |
| `GET /api/rates/history` · `GET /api/rates/history/export` | admin | History list and CSV download |
| `GET/PUT /api/settings` | admin | Read / update store settings |
| `GET/POST /api/purity-rules` · `PUT/DELETE /api/purity-rules/{id}` | admin | Manage purity rules |
| `GET/POST /api/rate-locks` · `PUT /api/rate-locks/{id}/cancel` · `PUT /api/rate-locks/{id}/complete` | admin | Manage rate locks |
| `GET /api/audit-logs` | admin | Paginated audit log |
| `GET /api/integrations/fyers/status` · `auth-url` · `POST preview` · `POST apply` · `DELETE token` | admin | Fyers feed controls |
| `GET /api/integrations/fyers/callback` | public | Fyers OAuth redirect target |

Interactive API docs are available at `http://localhost:8000/docs` while the backend is running.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Backend API | Python, FastAPI, Uvicorn |
| Database access | SQLAlchemy 2.0 ORM, Alembic migrations |
| Database | SQLite (default) or PostgreSQL via `psycopg` |
| Auth | `python-jose` JWT (HS256), `passlib` + `bcrypt` password hashing |
| Settings | `pydantic-settings` reading `.env` files |
| HTTP client | `httpx` (Fyers API calls) |
| Live updates | FastAPI WebSockets |
| Frontend | React 18, React Router 6, TypeScript, Vite 5 |
| Styling / icons | Tailwind CSS 3, `lucide-react` |
| Charts | Custom SVG candlestick component |
| Tests | `pytest` (backend), Vitest + Testing Library + jsdom (frontend) |

---

## Run it locally

### Prerequisites

- Python 3.11 or newer (the code uses `X | None` type syntax)
- Node.js 18 or newer and npm
- Windows PowerShell commands are shown; on macOS/Linux use `source .venv/bin/activate` and `cp` instead of `copy`.

### 1. Backend (terminal 1)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env        # then edit .env – at least set JWT_SECRET
alembic upgrade head          # create tables
python -m app.seed            # create admin user, settings and purity rules
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Shortcut: `.\start_backend.ps1` does all of the above (except copying `.env`). `start_backend.bat` does the same without the Alembic step – the app also creates missing tables on start-up.

Demo rates for testing only:

```powershell
python -m app.seed --sample
```

### 2. Frontend (terminal 2)

```powershell
cd frontend
npm install
npm run dev                   # http://127.0.0.1:5173
```

Shortcut: `.\start_frontend.ps1` or `start_frontend.bat`.

### 3. Open the app

| Page | URL |
| --- | --- |
| Admin login | `http://localhost:5173/login` |
| Customer display | `http://localhost:5173/display` |
| Backend health | `http://localhost:8000/api/health` |
| API docs | `http://localhost:8000/docs` |

Sign in as `admin` with the temporary password that `app/bootstrap.py` seeds, then **change it immediately** from the dashboard warning (or with `POST /api/auth/change-password`).

---

## Configuration

Copy `backend/.env.example` to `backend/.env` (and `frontend/.env.example` to `frontend/.env` if your backend is not on `localhost:8000`). The backend reads the project-root `.env` first and then `backend/.env`; values in `backend/.env` win.

| Variable | Used by | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | backend | SQLAlchemy database URL. Defaults to a SQLite file `backend/bullion.db`. Use a `postgresql+psycopg://` URL for PostgreSQL. |
| `JWT_SECRET` | backend | Secret used to sign login tokens. **Change it** to a long random value. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | backend | How long a login token stays valid (default 720 = 12 hours). |
| `CORS_ORIGINS` | backend | Comma-separated list of allowed frontend origins. Also used to accept WebSocket connections. |
| `FYERS_CLIENT_ID` | backend | Your Fyers app ID (optional feature). |
| `FYERS_SECRET_KEY` | backend | Your Fyers app secret (optional feature). |
| `FYERS_REDIRECT_URI` | backend | Where Fyers sends you after login; must match the URI registered in your Fyers app. |
| `FYERS_ACCESS_TOKEN` | backend | Optional ready-made access token. If empty, the token saved by the login flow is used. |
| `FYERS_API_BASE` | backend | Fyers API base URL. |
| `FYERS_REQUEST_TIMEOUT_SECONDS` | backend | Timeout for Fyers HTTP calls. |
| `VITE_API_URL` | frontend | Backend base URL. The WebSocket URL is derived from it. |

**In-app settings** (stored in the database, edited from Admin → Settings): `store_name`, `display_title`, `currency_symbol`, `default_validity_minutes`, `gst_percentage`, `customer_disclaimer`, `theme`, `rate_source`, `mock_feed_enabled`, `mock_feed_auto_apply`, `mock_feed_interval_seconds`, `fyers_feed_enabled`, `fyers_auto_apply`, `fyers_refresh_interval_seconds`, `fyers_gold_symbol`, `fyers_silver_symbol`, `fyers_gold_ltp_to_10g_multiplier`, `fyers_silver_ltp_to_kg_multiplier`.

---

## Database, backup and reset

- **Migrations:** from `backend/`, run `alembic upgrade head`. The initial schema is in `backend/alembic/versions/0001_initial_schema.py`.
- **Switch to PostgreSQL:** set `DATABASE_URL` to your PostgreSQL URL, then run `alembic upgrade head` and `python -m app.seed`.
- **Back up SQLite:** stop the backend and copy `backend/bullion.db` to a safe place.
- **Reset the admin password (local only):** stop the backend, move or delete `backend/bullion.db`, then run `alembic upgrade head` and `python -m app.seed` again. This creates a fresh database with the default admin (all rates and history in that file are gone).

---

## Tests

```powershell
# Backend – 21 tests: auth, rates, calculations, rate locks, audit, Fyers integration
cd backend
pytest

# Frontend – display page, login + dashboard, history filter/export, rate locks
cd frontend
npm test
npm run build      # type-checks with tsc, then builds with Vite
```

Backend tests use an in-memory SQLite database, so they never touch `bullion.db`.

---

## Folder map

```text
.
├── .env.example                  # Root env example (backend + frontend variable names)
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, routers, start-up seeding and feed loops
│   │   ├── config.py             # Settings loaded from .env files
│   │   ├── database.py           # SQLAlchemy engine/session (SQLite foreign keys on)
│   │   ├── models.py             # Tables: users, rate_snapshots, purity_rules, settings, rate_locks, audit_logs
│   │   ├── schemas.py            # Pydantic request/response models and validation limits
│   │   ├── security.py           # bcrypt hashing and JWT create/verify
│   │   ├── deps.py               # Current-user and admin-only dependencies
│   │   ├── bootstrap.py          # Default admin, purity rules, settings, optional sample rate
│   │   ├── seed.py               # CLI: python -m app.seed [--sample]
│   │   ├── routers/              # auth, rates, display (+WebSocket), settings, rate_locks, integrations, audit
│   │   └── services/             # calculations, websocket manager, audit, settings, mock_feed, fyers_feed
│   ├── alembic/                  # Migration environment and initial schema
│   ├── tests/                    # pytest suite
│   ├── requirements.txt          # Python dependencies
│   ├── setup_fyers.ps1           # Prompts for Fyers credentials and writes backend/.env
│   └── start_backend.ps1/.bat    # One-click backend start (venv, install, seed, run)
└── frontend/
    ├── src/
    │   ├── App.tsx               # Routes: /login, /display, /admin/* (protected)
    │   ├── pages/                # Dashboard, Rates, History, RateLocks, Settings, Audit, Display, Login
    │   ├── components/           # Admin layout, rate tables/cards, candlestick chart, dialogs, inputs
    │   ├── lib/                  # API client, auth context, toast notifications
    │   ├── types.ts              # Shared TypeScript types
    │   └── test/                 # Vitest tests
    ├── package.json              # Scripts: dev, build, preview, test
    ├── vite.config.ts            # Dev server on 127.0.0.1:5173 and test setup
    └── start_frontend.ps1/.bat   # One-click frontend start
```

---

## Good to know

- **Change the defaults before real use.** Set your own `JWT_SECRET` and change the seeded admin password on first login.
- **Manual rates are final.** The rate on the display is always the latest saved snapshot. Feeds only change it when their "auto apply" switch is on (or when you press Apply).
- **Mock feed is for testing.** It adds random movement to the last rate. Keep it off in a live showroom.
- **A first rate is needed.** Until a rate is saved, the display shows "No rate configured". For the first Fyers apply with no previous rate, both gold and silver symbols must be set.
- **Fyers is quotes-only.** The integration reads quotes; it does not place, modify, cancel or match trades. The access token is kept in `backend/.fyers_access_token` (git-ignored) and is never sent to the display.
- **Local network only by default.** Both servers bind to `127.0.0.1`. To show the display on another device, change the host settings and add that origin to `CORS_ORIGINS`.
- **Root vs backend `.env`.** The root `.env.example` uses a SQLite path relative to the project root, while `backend/.env.example` uses one relative to `backend/`. Run the backend from the folder that matches the `.env` you use.
- **Secrets stay out of git.** `.gitignore` excludes `.env` files, databases, `*token*`/`*secret*` files and the Fyers token file.
