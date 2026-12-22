# OpsPulse

Development workspace for service monitoring and incident management. The isolated demo server works. The application is awaiting the required CodeZero development sessions. See the [usage record](docs/CODE0_USAGE.md).

## Local setup

Use Node 24 and npm 11. Run these commands from the repository root.

```sh
npm ci
npm run lint
npm run test:demo
npm run mongo -- --verify
```

The first MongoDB run downloads a real MongoDB Community server binary to the ignored .cache directory. The launcher uses WiredTiger in .data/mongodb and binds only to loopback on port 27028. The verification command starts the replica set, pings it through Mongoose and stops it. Use npm run mongo to keep it running for development. This unauthenticated database is for local use on a trusted machine only.

## Isolated HTTP demo

Copy .env.example to .env. Set DEMO_ENABLED=true and use a unique random DEMO_KEY of at least 32 characters. Generate each secret separately with the following command. Keep the values private.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run demo
```

The simulator defaults to 127.0.0.1 on port 4311. Use a 24-character lowercase hexadecimal service ID. GET /probe/{id} starts healthy. POST /control/{id}/{mode} requires an Authorization header with Bearer followed by the demo key. Modes include healthy, slow (1.5 seconds), outage (503), error (500), temporary (503 for 30 seconds), intermittent (alternating 503 and 200) and recovery (reset). Scenario state is transient. Never expose the control port publicly. The smoke test starts its own ephemeral HTTP listener without an environment file.

## Planned architecture

```mermaid
flowchart LR
  Browser[React + TanStack Query] -->|REST| API[Express]
  API -->|authenticated Socket.IO| Browser
  API --> DB[(MongoDB replica set)]
  Worker[Bounded check worker] --> DB
  Worker --> Policy[Outbound validation]
  Policy --> External[Public HTTP services]
  Worker -->|development only, fixed destination| Demo[HTTP simulator]
```

The first milestone will follow one owned service from registration through a real probe, a simulated outage, an incident and recovery. The simulator test alone cannot verify that workflow.
