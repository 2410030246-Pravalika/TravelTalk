# TravelTalk

TravelTalk is a travel-focused translation app for text, spoken audio, and photos
of signs or menus. It also includes a multilingual phrasebook, saved translations,
and personal translation history. The React frontend communicates with a FastAPI
backend, which uses Gemini for AI features and MongoDB for account and travel data.

## Technologies

- **Frontend:** React 19 and TypeScript, built and served with Vite. React Router
  handles page navigation, Tailwind CSS styles the interface, and Motion and
  Lucide provide animation and icons.
- **Backend:** Python 3.11+, FastAPI, Pydantic Settings, and Uvicorn provide the
  REST API and runtime configuration.
- **AI and language services:** The Google GenAI SDK connects the backend to
  Gemini. MyMemory supplies phrasebook translations, and Google Translate TTS
  is available as a speech-synthesis fallback.
- **Data and authentication:** MongoDB stores accounts, preferences, sessions,
  translation history, saved translations, phrasebook translations, and audio
  cache entries. PyMongo provides database access; `pwdlib` hashes passwords,
  and signed JWTs identify authenticated sessions.
- **Hosting:** Vercel serves the Vite frontend and runs the FastAPI backend as
  separate services. `/api/` requests are routed to the backend.

## AI features

- **Text translation:** Gemini translates user text and returns the detected
  language, transliteration when useful, and a travel-context tip.
- **Photo translation:** Gemini reads text from uploaded sign or menu images,
  identifies the language, and translates the extracted text. Images are
  processed in memory and are not saved as public image files.
- **Voice translation:** Gemini transcribes recorded speech. The transcript
  can then be translated through the text-translation flow.
- **Text-to-speech:** Gemini generates spoken audio on demand; Google Translate
  TTS is used as a fallback. Audio results are cached by text and language.
- **Phrasebook translation:** Bundled travel phrases are supplemented with
  translations from MyMemory. Gemini fills phrases MyMemory cannot translate,
  and successful results are cached in MongoDB.

## How it works

1. The browser loads the React single-page app. Public pages and authenticated
   tools are routed by React Router; the frontend sends API requests to the
   same-origin `/api/` path.
2. FastAPI validates each request and checks the user's session for protected
   features. For text translation it calls Gemini and returns the translation,
   detected language, transliteration, and a travel-context tip.
3. Voice translation sends recorded audio to the transcription endpoint, then
   translates the transcript. Speech playback is generated on demand and cached
   by text and language. Image scanning sends the uploaded image for text
   extraction and translation; the original image is processed in memory rather
   than saved as public image storage.
4. The phrasebook starts with bundled travel phrases. Missing translations are
   requested from MyMemory, with Gemini used for phrases MyMemory does not
   provide; successful results are cached in MongoDB. Authenticated users can
   save translations and view or manage their own history and preferences.
5. In production, Vercel routes `/api/` calls to FastAPI and serves the frontend
   for the remaining paths, allowing React Router to handle direct page URLs.

## Requirements

- Node.js and npm
- Python 3.11 or newer
- MongoDB 7.0 or newer, locally or through MongoDB Atlas
- A Gemini API key for AI translation, OCR, transcription, speech, and automatic
  phrasebook translations

## Set up MongoDB on macOS

Install and start MongoDB Community Edition with Homebrew:

```sh
brew tap mongodb/brew
brew install mongodb-community@8.0
brew services start mongodb-community@8.0
```

## Configure and install

From the project root:

```sh
npm install
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
cp -n backend/.env.example backend/.env
```

The backend reads configuration from `backend/.env`. Set `MONGODB_URI` to your
local MongoDB or Atlas connection string and `MONGODB_DATABASE` to the database
name. Set `JWT_SECRET` to a newly generated secret. Keep all credentials in
this file, not in frontend code.

```dotenv
MONGODB_URI=mongodb://localhost:27017
MONGODB_DATABASE=traveltalk
JWT_SECRET=<output-of-openssl-rand>
For local MongoDB: Use mongodb://localhost:27017 (or your local instance URI).

For MongoDB Atlas: Paste your Atlas connection string (SRV URI), percent-encode any special characters in your database username/password (such as @, :, /, ?, #, %), and—if deploying to Vercel—add 0.0.0.0/0 under Network Access in Atlas with the temporary toggle turned off so serverless functions can connect.
```

Generate a signing secret on macOS with:

```sh
openssl rand -hex 32
```

For MongoDB Atlas, use the connection string provided by Atlas and percent-encode
URL-reserved characters in the username or password.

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
`PASSWORD_RESET_RATE_WINDOW_MINUTES` can adjust those limits. The API creates
its required MongoDB indexes automatically when it first connects.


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

- `MONGODB_URI`: required; a reachable MongoDB connection string
- `MONGODB_DATABASE`: MongoDB database name (normally `traveltalk`)
- `JWT_SECRET`: required; a unique random secret of at least 32 characters
- `APP_ENVIRONMENT=production`
- `COOKIE_SECURE=true`
- `FRONTEND_URL`: the deployed Vercel origin, used for password-reset links

Optional feature variables:

- `GEMINI_API_KEY`: enables Gemini-powered translation, phrasebook completion,
  voice, and OCR
- `GEMINI_REQUEST_TIMEOUT_MS`: total time budget in milliseconds for translation,
  OCR, and transcription, shared by primary and fallback attempts (defaults to
  `10000`)
- Phrasebook requests translate the selected category with the keyless
  MyMemory API before responding, then use Gemini for any phrases MyMemory
  could not translate. Successful translations are cached in MongoDB and are
  still returned if MongoDB cannot save the cache. MyMemory may enforce
  public-service quotas or rate limits.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and optionally
  `SMTP_FROM_EMAIL`: configure password-reset email delivery (`SMTP_PORT` is
  normally `587`)
- `CORS_ORIGINS`: only needed if the API is called from a different origin;
  include the frontend origin in that case

## Troubleshoot translation latency

Backend logs include per-request HTTP durations and per-model Gemini durations,
without logging translation text or credentials. In Vercel function logs, compare
the `HTTP ... duration_ms` entry with `Gemini generation ... duration_ms` to
distinguish provider latency from other API work. The `/api/health` endpoint
does not check MongoDB connectivity.

Do not configure `GEMINI_API_KEY`, database credentials, or signing secrets as
frontend build variables. Vercel does not provision MongoDB; use MongoDB Atlas
or another reachable MongoDB service. Set `MONGODB_URI` explicitly in the
runtime environment; the local `.env.example` supplies a development URI.
