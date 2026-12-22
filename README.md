# OpsPulse

HTTP monitoring and incident management for developers managing several APIs. Register a service once, observe real checks and follow an outage from detection to recovery without switching between dashboards and logs.

[Watch the recorded demo](screenshots/lifecycle.webm) · [Test report](docs/TEST_REPORT.md) · [API](docs/API.md) · [CodeZero evidence](docs/CODE0_USAGE.md)

![Dashboard during a controlled checkout outage](screenshots/dashboard.png)

## What to try

- Register a workspace, add a service, adjust the threshold and compare manual and scheduled checks.
- Watch an outage open one incident. Acknowledge it, add an investigation note and watch it resolve on recovery.
- View status, uptime, latency, downtime and error categories. Download availability, response, incident or check CSVs for a date range.
- Switch themes, review sessions and activity, and open a second tab to see live notifications and status changes.

The screenshots show real probes of controlled HTTP services. The optional historical seed is separately labelled. No paid monitoring provider is required.

## Architecture

```mermaid
flowchart LR
  Browser[React SPA] -->|REST| API[Express API]
  API -->|Socket.IO| Browser
  API --> DB[(MongoDB replica set)]
  Worker[Scheduled and manual worker] --> DB
  Worker -->|public IP validation| HTTP[Public HTTP endpoints]
  Worker -->|development only| Demo[Controlled demo server]
  Worker -->|after commit| API
```

The server runs the API and worker in one Node process. Mongoose stores users, preferences, sessions, services, checks, incidents, notifications and activity. The worker writes each result and related transitions in a transaction. A partial unique index prevents two active incidents for one owned service.

| Layer    | Tools                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| UI       | React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Recharts, Lucide, React Hook Form and Zod         |
| API      | Node 24, Express 5, Mongoose, Socket.IO, JWT, bcrypt, Zod, Pino, Helmet, CORS, express-rate-limit, Swagger UI and OpenAPI |
| Storage  | MongoDB 8 replica set with WiredTiger                                                                                     |
| Delivery | npm workspaces, Git, GitHub Actions, Docker Compose, nginx, ESLint, Prettier, Vitest, Supertest and Playwright            |

[Architecture and lifecycle diagrams](docs/ARCHITECTURE.md) · [Database relationships](docs/DATABASE.md) · [Security](docs/SECURITY.md) · [Limits](docs/LIMITATIONS.md)

## Quick start

Use Node 24, npm 11 and Git. The container path also requires Docker with Compose v2. Run commands from the repository root.

```sh
git clone https://github.com/Akash-3/opspulse.git
cd opspulse
node scripts/configure.js
```

The configuration helper creates a local, ignored .env with random secrets and enables the controlled demo. It refuses to overwrite an existing file. For normal monitoring set DEMO_ENABLED=false. See [.env.example](.env.example) for defaults.

### Docker

```sh
docker compose --profile demo up --build -d --wait
```

Open [OpsPulse](http://127.0.0.1:5173) or [Swagger](http://127.0.0.1:5173/api/v1/docs/). Use the exact hostname in APP_ORIGIN. MongoDB uses a named volume. Stop with `docker compose --profile demo down`. To run without the simulator, disable it in .env and omit the profile.

### Without Docker

```sh
npm ci
npm run build
```

Run each command below in a separate terminal, in order. Wait for MongoDB readiness before starting the API.

| Command               | Process                                                                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| npm run mongo         | Local MongoDB replica set on 127.0.0.1 port 27028. Downloads the real server binary on first run and keeps files in .data/mongodb |
| npm run demo          | Local simulator on 4311. Omit if disabled                                                                                         |
| npm run api           | Compiled API on 4000. Rebuild after server changes                                                                                |
| npm run dev -w client | Vite on 5173 with HTTP and WebSocket proxy                                                                                        |

Alternatively supply MONGODB_URI for an existing replica set and skip the launcher. A standalone database cannot run the transactions. The local launchers are for trusted development machines. For production use NODE_ENV=production, a secure MongoDB connection, strong independent secrets, HTTPS and matching APP_ORIGIN. Review [deployment safeguards](docs/SECURITY.md) before opening access.

## Two-minute demonstration

1. Create an account and choose **Add service**. Select **Use controlled demo endpoint**, name it Checkout API and choose 10 seconds. Keep the expected code at 200.
2. Save and wait for Operational. Open Incidents in another tab.
3. Choose **slow** and **Apply scenario**. Check now to see Degraded. Change to **outage** and wait for a scheduled check. A real 503 creates an incident. Another failed check increments the count.
4. Acknowledge and investigate it. Apply **recovery** and check again. Verify resolution, the timeline and the two notifications.
5. Open Analytics and export checks. Other scenarios include a 500 error, alternating failures and a 30-second temporary outage.

For optional historical data, after creating a demo service run `npm run seed -- your-email@example.org` with your local registration email and the same database configuration. Select **Seeded history** in Analytics and choose seven days. This creates 168 synthetic hourly checks only. It changes no live incident or service status.

[Services](screenshots/services.png) · [Performance](screenshots/service.png) · [Investigation](screenshots/incident.png) · [Recovery](screenshots/recovered.png) · [Analytics](screenshots/analytics.png) · [Notifications](screenshots/notifications.png) · [Mobile](screenshots/mobile.png) · [Dark mode](screenshots/dark.png) · [Swagger](screenshots/swagger.png)

## Verification

Stop local instances first. Tests need ports 4000, 4311 and 5173. The MongoDB harness starts disposable real replica sets.

```sh
npm ci
npm run lint
npm run build
npm test -w server
npm run test:demo
npx playwright install chromium
npm run e2e
npm audit
```

Set PW_CHANNEL=chrome to use installed Chrome. Set CAPTURE=1 to record fresh screenshots and video. npm run format applies Prettier. [Workflow](.github/workflows/checks.yml) runs checks and a Compose readiness test.

## Development and next steps

CodeZero in VS Code contributed five reviews covering the manual check API, MongoDB uniqueness, worker leases, React refresh handling and recovery tests. Codex operated the extension, implemented changes and ran checks. CodeZero proposed several details that needed correction, including the incident index. [Read the prompts, decisions and independent checks](docs/CODE0_USAGE.md).

Next priorities are shared rate budgets, a durable event outbox and horizontally scaled workers. Current measurements use HTTP headers, one region and sample-based uptime. See [known limitations](docs/LIMITATIONS.md).
