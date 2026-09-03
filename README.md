# Bullion Rate Board

Local PC-based jewellery showroom bullion rate board. It is an internal rate management and display system, not an exchange, trading platform, or order matching engine.

## What It Includes

- FastAPI backend with SQLite by default and PostgreSQL support through `DATABASE_URL`.
- JWT admin login with bcrypt password hashing.
- Default seeded admin: `admin / admin123`.
- Manual gold and silver rate updates with 24K, 22K, 18K, 14K calculations.
- Buy/sell spreads, premium, margin, GST toggle, history, CSV export, settings, audit logs, mock feed mode, optional Fyers quote feed, and rate locks.
- Public customer display at `http://localhost:5173/display` with WebSocket live updates.

## Backend Setup

```powershell
cd C:\Users\lenovo\Documents\Codex\2026-06-23\cr\outputs\bullion-rate-board\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Shortcut:

```powershell
.\start_backend.ps1
```

## Frontend Setup

Open a second terminal:

```powershell
cd C:\Users\lenovo\Documents\Codex\2026-06-23\cr\outputs\bullion-rate-board\frontend
npm install
npm run dev
```

Shortcut:

```powershell
.\start_frontend.ps1
```

## Open The App

- Admin: `http://localhost:5173/login`
- Customer display: `http://localhost:5173/display`
- Backend health: `http://localhost:8000/api/health`
- API docs: `http://localhost:8000/docs`

Default admin credentials:

```text
username: admin
password: admin123
```

Change the password before daily use from the dashboard warning after first login, or with `POST /api/auth/change-password`.

## Optional Fyers Feed

Do not hardcode your Fyers key in source files. Add credentials to `backend/.env` or the project root `.env`:

```text
FYERS_CLIENT_ID=your-app-id-100
FYERS_SECRET_KEY=your-secret
FYERS_REDIRECT_URI=http://127.0.0.1:8000/api/integrations/fyers/callback
```

Then restart the backend, open Admin > Settings > Fyers Feed, save your gold/silver symbols and multipliers, click `Open Login`, complete the Fyers login, then use `Preview Feed` or `Apply Feed`. The callback saves the access token locally in `backend/.fyers_access_token`; the token is never returned in public display settings.

## Database And Migrations

SQLite is the default local database. From `backend/`:

```powershell
alembic upgrade head
python -m app.seed
```

To create demo rates for testing only:

```powershell
python -m app.seed --sample
```

To use PostgreSQL later, edit `backend/.env`:

```text
DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/bullion_rate_board
```

Then run:

```powershell
alembic upgrade head
python -m app.seed
```

## Backup SQLite Database

Stop the backend, then copy:

```powershell
copy .\bullion.db .\bullion-backup.db
```

## Reset Admin Password

For a local reset, delete or move `backend/bullion.db`, then rerun:

```powershell
alembic upgrade head
python -m app.seed
```

This recreates `admin / admin123`.

## Checks

Backend:

```powershell
cd backend
pytest
```

Frontend:

```powershell
cd frontend
npm run build
npm test
```

## Notes

- Manual admin rates are treated as the final showroom rates.
- The normal seed command creates users/settings/purity rules only; demo rates are opt-in with `python -m app.seed --sample`.
- Mock feed never changes final rates unless both `mock_feed_enabled` and `mock_feed_auto_apply` are enabled in settings.
- Fyers feed is quotes-only. It does not place, modify, cancel, or match trades.
- No Arihant scraping, Arihant APIs, or trading execution are used.
