# D&D Dynamic Ecosystem & Faction Network Simulator

A pragmatic full-stack starter for evolving fantasy worlds. Spring Boot 3 / Java 21 provides JWT-protected PostgreSQL APIs; the Vite React dashboard visualizes worlds, factions, events, and simulation logs.

## Run locally

### Docker Compose (recommended)

Copy `.env.development.example` to `.env.development`, then run:

```sh
cp .env.development.example .env.development
docker compose up --build
```

Open the dashboard at http://localhost:5173. Verification and password-reset emails are captured by Mailpit at http://localhost:8025.

### Run the API and UI directly

Start the local database and Mailpit with `docker compose up -d db mailpit`, then set the backend values from `.env.example` in your shell or IDE run configuration. Spring Boot does not automatically load that example file.

Run the API with `cd backend && mvn spring-boot:run`, then run the UI with `cd frontend && npm install && npm run dev`. Vite defaults to `http://localhost:8080` for the API origin; if it differs, copy `frontend/.env.example` to `frontend/.env.local` and edit `VITE_API_BASE_URL`.

The UI is at http://localhost:5173 and the API at http://localhost:8080.

Register an account, create a world, then run simulations. `GET /api/worlds/{id}/export` provides a JSON snapshot for world data; back up the `faction-uploads` volume separately to include uploaded images. The API validates request payloads and returns consistent JSON errors.

World names and descriptions can be edited from the selected-world panel. Deleting a world also deletes its factions, events, and chronicle entries, and stops its scheduled simulation.

Faction crests can be added as an image URL or uploaded from JPG, PNG, WebP, or GIF files. Uploads are optimized in the browser, saved in the persistent `faction-uploads` Docker volume, and referenced by path in PostgreSQL. Back up this volume alongside the database; it is retained when containers are recreated and removed only when explicitly deleting Compose volumes.

Use **Settings → Appearance** to switch between the parchment light and obsidian dark themes. The selection is saved in this browser; shared palette tokens are defined in `frontend/src/index.css`.

### World event types

Event types are stored in the `event_types` table. Generated-event category types are derived from the categories in `backend/src/main/resources/event_templates.csv` when the API starts; their codes are the uppercase category names. Existing event-type records are retained for historical and manually authored/imported events. `GET /api/event-types` returns the enabled types and their metadata. Event requests send an enabled `type` code, and an event's category/domain is derived from that catalog entry.

### Event templates

Generated events are loaded into the `event_templates` database table from `backend/src/main/resources/event_templates.csv` at API startup. The CSV is the sole source of generated-event categories: add or edit rows there, then rebuild/redeploy and restart the API to reload the catalog. Its columns are `category`, `faction_count`, `template`, and deltas for arcane power, manpower, wealth, political power, and territory. `faction_count` is `1` or `2`; use `{faction_1}` and, for two-faction entries, `{faction_2}` in the narrative. Deltas are signed changes, and each two-faction row applies the same five deltas to both factions. Stat values remain bounded by the existing faction-stat limits.

For AI-assisted generation of large, valid catalog additions, see [the event-template generation prompt](docs/event-template-generation-prompt.md).

The dashboard's **Trigger event** controls can select any category or Random, a specific or random first faction, an optional specific or random second faction, and a severity of 0.5 or a whole number from 1 to 5 (default 1). The selected severity multiplies every template stat delta before it is applied to each participant. Since faction stats are whole numbers, fractional results are rounded to the nearest whole point, with exact halves rounded away from zero. `GET /api/worlds/{id}/event-categories` returns the categories in the loaded template catalog. The template is selected from entries matching the chosen category and number of participants. Dashboard random turns, Java scheduled turns, and the Go runner all choose from the same eligible template catalog.

Faction details include the event description and actions to remove an event. Removing an event restores the saved pre-event stats for its affected factions.

Faction and event responses include a `version`. Include that value in faction and event `PUT` requests. Updates with a stale version return `409 Conflict`; reload the resource before retrying.

### Dashboard periodic simulation

The dashboard's periodic simulation controls start one scheduled random turn for the selected world immediately, then repeat at the chosen interval. Choose an interval from 1 to 1440 minutes and a severity of 0.5 or a whole number from 1 to 5. The dashboard refreshes the world snapshot while the schedule is active so generated events appear in the chronicle. Stop the schedule from the same controls or sign out to stop all schedules owned by that user; a turn already in progress may still finish.

Schedules run in the Java API process, are scoped to the authenticated owner and world, and are not persisted. They stop if the API restarts, and a multi-instance deployment runs schedules only in the instance that received the start request. Users can run schedules independently for worlds they own.

Example event request:

```json
{
  "title": "A pact is signed",
  "type": "ALLIANCE",
  "targetFactionId": "faction-id",
  "secondTargetFactionId": null,
  "powerDelta": 0,
  "wealthDelta": 5,
  "manpowerDelta": 0,
  "influenceDelta": 3,
  "territoryDelta": 0,
  "details": "The factions agree to mutual defense."
}
```

### Go world simulation runner

The Go runner requests random turns from the authenticated Java API, so it uses the same database-backed event templates as dashboard and scheduled turns. It starts paused; use `play`, `pause`, `interval <minutes>`, `severity <0.5|1-5>`, and `status` in its console. The interval, severity, and play state live in the runner process and reset when it exits.

```powershell
cd tools\world-simulation
$env:FACTION_STAT_TRACKER_TOKEN = "<access-token>"
go run . -world <world-id> -interval-minutes 5 -severity 1
```

The runner supports intervals from 1 to 1440 minutes, severity 0.5 or whole-number multipliers from 1 to 5, and requires an access token with permission to read and update the selected world.

### Password reset

Configure `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM`, and any required SMTP credentials in `.env.development` to deliver reset links. Reset requests return the same `202 Accepted` response whether or not the email is registered. The reset token expires after `PASSWORD_RESET_EXPIRATION_MS` (15 minutes by default), can only be used once, and successful password changes revoke the user's refresh-token sessions.

- `POST /api/auth/password-reset/request` with `{"email":"user@example.com"}`
- `POST /api/auth/password-reset/confirm` with `{"token":"...","newPassword":"..."}`

### Email verification

New accounts are created as unverified and receive no access or refresh tokens until they confirm their email. The verification link expires after 24 hours by default and can only be used once; the backend stores only a hash of the token. Sign-in is rejected until verification succeeds. The frontend displays a confirmation screen, supports resending the email, and sends the token in a POST request from the URL fragment so it is not included in HTTP requests or referrer headers.

- `POST /api/auth/email-verification/request` with `{"email":"user@example.com"}` returns a generic `202 Accepted` response.
- `POST /api/auth/email-verification/confirm` with `{"token":"..."}` verifies the account.

Set `EMAIL_VERIFICATION_EXPIRATION_MS` to change the link lifetime. Existing users are treated as verified when the schema is updated. The verification sender uses the same `JavaMailSender` configuration as password resets.

For Resend SMTP, set `MAIL_HOST=smtp.resend.com`, `MAIL_PORT=587`, `MAIL_USERNAME=resend`, `MAIL_SMTP_AUTH=true`, and `MAIL_SMTP_STARTTLS_ENABLE=true`. For this project, the sender should be `noreply@mail.factionchronicle.party` after `mail.factionchronicle.party` is verified in Resend. In local Docker development, put `RESEND_API_KEY` in the ignored `.env.development` file; in deployment, configure it as a secret. Spring uses it as the SMTP password. Never commit or paste the key into chat. Production also requires `FRONTEND_URL` to be the deployed HTTPS frontend origin.

For local Docker development, `.env.development.example` configures Mailpit on port 1025; open `http://localhost:8025` to view captured messages and click the verification link. This requires no domain and does not send mail externally. Compose passes `.env.development` settings through to the backend, so changing them to the Resend values above enables real delivery after the domain and DNS are verified. When running the backend directly on the host while Mailpit is running in Compose, use `MAIL_HOST=localhost` and `MAIL_PORT=1025`.

The browser should obtain a CSRF token from `GET /api/auth/csrf` before sending these state-changing requests. The reset link targets `/reset-password#token=...` on `FRONTEND_URL`, keeping the token in the URL fragment so it is not sent in HTTP requests or referrer headers; the frontend page is responsible for reading it and submitting the token and new password.
