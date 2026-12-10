# D&D Dynamic Ecosystem & Faction Network Simulator

A pragmatic full-stack starter for evolving fantasy worlds. Spring Boot 3 / Java 21 provides JWT-protected PostgreSQL APIs; the Vite React dashboard visualizes worlds, factions, events, and simulation logs.

## Run locally

1. Start PostgreSQL (`docker compose up db -d`) or set the variables in `.env.example`.
2. Run the API: `cd backend && mvn spring-boot:run`.
3. Run the UI: `cd frontend && npm install && npm run dev`.

The UI is at http://localhost:5173 and the API at http://localhost:8080. Docker Compose runs the complete stack with `docker compose up --build`.

Register an account, create a world, then run simulations. `GET /api/worlds/{id}/export` provides a JSON snapshot suitable for backups/import pipelines. The API validates request payloads and returns consistent JSON errors.

World names and descriptions can be edited from the selected-world panel. Deleting a world also deletes its factions, events, and chronicle entries, and stops its scheduled simulation.

Use **Settings → Appearance** to switch between the parchment light and obsidian dark themes. The selection is saved in this browser; shared palette tokens are defined in `frontend/src/index.css`.

### World event types

Event types are stored in the `event_types` table and seeded from `backend/src/main/resources/faction_event_categories.csv` when the API starts. Existing catalog entries are not overwritten by startup seeding. `GET /api/event-types` returns the enabled types and their metadata. Event requests send only the stable `type` code; the event's category/domain is derived from that catalog entry. Targeting is inferred from faction IDs: no target IDs applies the event to every faction, one ID targets one faction, and two distinct IDs target both factions. Random simulation chooses an enabled catalog type, and imported events must reference an enabled type code.

Generated random events use the selected type's impact profile instead of assigning a random sign to a random stat. For example, alliances improve manpower and influence, monetary gains increase wealth, and conflicts reduce manpower, wealth, and power. Ambiguous events such as migration can represent either an influx or an exodus. To keep generated turns gradual, their base magnitude is now a random value from 1 to the selected severity (1–5); effects are softened further as a stat approaches 0 or 100. Severity 3 therefore generates no more than 3 points per affected stat before boundary softening. This applies to dashboard random and periodic turns and to the Go runner; manually authored events continue to use their explicitly supplied deltas.

Faction and event responses include a `version`. Include that value in faction and event `PUT` requests. Updates with a stale version return `409 Conflict`; reload the resource before retrying.

### Dashboard periodic simulation

The dashboard's periodic simulation controls start one scheduled random turn for the selected world. Choose an interval from 1 to 1440 minutes and a severity from 1 to 5; the first turn runs after the selected interval. The dashboard refreshes the world snapshot while the schedule is active so generated events appear in the chronicle. Stop the schedule from the same controls or sign out to stop all schedules owned by that user; a turn already in progress may still finish.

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

The Go runner creates random events through the authenticated Java API, so faction changes and chronicle logs are persisted by the backend. It starts paused; use `play`, `pause`, `interval <minutes>`, and `severity <1-5>` in its console. Severity sets the maximum generated delta, with a value from 1 through that severity chosen per event; impacts are softened near stat boundaries. Manually submitted event deltas remain exact. The interval and play state live in the runner process and reset when it exits.

```powershell
cd tools\world-simulation
$env:FACTION_STAT_TRACKER_TOKEN = "<access-token>"
go run . -world <world-id> -interval-minutes 5 -severity 3
```

The runner supports intervals from 1 to 1440 minutes and requires an access token with permission to read and update the selected world.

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
