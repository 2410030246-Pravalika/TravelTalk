# TravelTalk

TravelTalk keeps its existing React/Vite interface and uses a FastAPI backend with
SQLAlchemy, Alembic, and MySQL for account and travel data.

## Requirements

- Node.js and npm
- Python 3.11 or newer
- MySQL 8.0 or newer
- A Gemini API key for AI translation, OCR, transcription, speech, and automatic
  phrasebook translations

## Set up MySQL on macOS

Install and start MySQL with Homebrew:

```sh
brew install mysql
brew services start mysql
```

Open the MySQL shell:

```sh
mysql -u root
```

Create a dedicated database and local application user:

```sql
CREATE DATABASE traveltalk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'traveltalk'@'localhost' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT ALL PRIVILEGES ON traveltalk.* TO 'traveltalk'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

## Configure and install

From the project root:

```sh
npm install
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
cp -n backend/.env.example backend/.env
```

The backend reads configuration from `backend/.env`. Fill in `DATABASE_URL`
with your MySQL username, password, host, port, and database name. Set
`JWT_SECRET` to a newly generated secret. Keep all credentials in this file,
not in frontend code.

```dotenv
DATABASE_URL=mysql+pymysql://traveltalk:replace-with-a-strong-password@127.0.0.1:3306/traveltalk?charset=utf8mb4
JWT_SECRET=<output-of-openssl-rand>
```

Generate a signing secret on macOS with:

```sh
openssl rand -hex 32
```

If the database password contains URL-reserved characters (such as `@`, `/`, or
`:`), percent-encode those characters in `DATABASE_URL`.

The `.env` file is ignored by Git. Never put database credentials, JWT
secrets, or Gemini keys in frontend code or commit them.

## Configure password-reset delivery

Password-reset links expire after 15 minutes and are stored as token hashes.
The existing email service currently delivers through SMTP; keep provider
configuration in `backend/.env`. Configure `SMTP_HOST`, `SMTP_PORT`,
`SMTP_USERNAME`, `SMTP_PASSWORD`, and optionally `SMTP_FROM_EMAIL`, and set
`FRONTEND_URL` to the URL where users open TravelTalk. For Gmail, use
`smtp.gmail.com`, port `587`, TLS, and a Google app password rather than your
normal account password. The email service module is the integration point for
adding Brevo or Resend later.

For local development without an email provider, set
`APP_ENVIRONMENT=development` and `PASSWORD_RESET_DEBUG_LINKS=true` in
`backend/.env`, with `FRONTEND_URL` using `localhost` or a loopback address. A
registered account's request response then includes a local reset link for
testing. This link is only returned when all of those development checks pass;
the request must also originate from a loopback client. Links carry the token
in a URL fragment, which is not sent to web servers in HTTP requests or referrer
headers; the reset page removes the fragment immediately after reading it. Leave
`PASSWORD_RESET_DEBUG_LINKS=false` and use `APP_ENVIRONMENT=production` in
production. With neither SMTP nor the local developer option enabled, the page
reports that password reset is unavailable instead of claiming an email was
sent. Reset requests are limited to five per email address and client IP per
15-minute window by default; `PASSWORD_RESET_RATE_LIMIT` and
`PASSWORD_RESET_RATE_WINDOW_MINUTES` can adjust those limits. Apply pending
schema updates with the Alembic command below and restart the API after changing
settings.

## Create or update the database schema

Run migrations from the project root:

```sh
backend/.venv/bin/alembic -c backend/alembic.ini upgrade head
```

Alembic owns schema creation and updates. The app does not import the old SQLite
database; the MySQL database starts with new accounts and data.

## Run locally

In one terminal, start FastAPI:

```sh
npm run dev:api
```

In another terminal, start the existing Vite frontend:

```sh
npm run dev
```

Open the Vite URL printed in the terminal (normally
<http://localhost:5173>). Vite proxies `/api` requests to FastAPI on port 8000.
The backend API documentation is available at <http://localhost:8000/docs>.

## Tests and production build

```sh
JWT_SECRET=test-only-secret-that-is-long-enough-123456 PYTHONPATH=backend backend/.venv/bin/python -m unittest discover -s backend/tests -v
npm run lint
npm run build
```

## Deploy on Vercel

The root `vercel.json` configures one Vercel project with an `app` Vite
frontend (the repository root) and a `backend` FastAPI service. Requests under
`/api/` are routed to FastAPI. File paths are served by the Vite build, and all
other paths resolve to its `index.html` for client-side routing. The frontend
uses same-origin `/api/...` URLs, so no `VITE_API_URL` or service binding is
needed.

Add these environment variables to the Vercel project before deploying and
configure the Production environment. Add separate Preview values only if
preview deployments should use a separate test database and credentials:

- `DATABASE_URL`: required; a reachable MySQL connection URL, including
  `?charset=utf8mb4`
- `JWT_SECRET`: required; a unique random secret of at least 32 characters
- `APP_ENVIRONMENT=production`
- `COOKIE_SECURE=true`
- `FRONTEND_URL`: the deployed Vercel origin, used for password-reset links

Optional feature variables:

- `GEMINI_API_KEY`: enables Gemini-powered translation, phrasebook completion,
  voice, and OCR
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and optionally
  `SMTP_FROM_EMAIL`: configure password-reset email delivery (`SMTP_PORT` is
  normally `587`)
- `CORS_ORIGINS`: only needed if the API is called from a different origin;
  include the frontend origin in that case

Do not configure `GEMINI_API_KEY`, database credentials, or signing secrets as
frontend build variables. Apply Alembic migrations to the production database
before using the deployed API. Vercel services do not provision the MySQL
database for this project. The API reads `DATABASE_URL` from the runtime
environment and intentionally has no local database fallback.
