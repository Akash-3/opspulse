# Verification report

Windows, 22 December 2026. Node 24.22.1, npm 11.19.1, MongoDB 8.0.16, headless Google Chrome.

| Check                | Observed result                                                                                                              |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Clean Git archive    | npm ci installed 429 packages. npm audit reported zero known vulnerabilities in the resolved tree.                           |
| Lint and TypeScript  | ESLint passed. Both strict TypeScript builds passed. Vite built the production frontend.                                     |
| Vitest and Supertest | 45 passed in four files. No skips. Disposable replica set, HTTP simulator and independent user sessions.                     |
| Standalone simulator | Three passed. The temporary endpoint actually returned to HTTP 200 after 30 seconds.                                         |
| Browser              | One multi-step Playwright scenario passed. Repeated successfully from a clean installation.                                  |
| Database             | Real mongod started, Mongoose ping returned 1. Transactions, partial unique index enforcement and observed samples verified. |
| Compose              | Local Windows machine has neither Docker nor WSL installed. See GitHub Actions for the separate Linux stack test.            |

The clean archive used an existing MongoDB binary and installed Chrome. npm warned about install scripts for bcrypt, esbuild and Scarf. bcrypt hashing and the build ran successfully. The simulator tests and the browser scenario run sequentially because they use the same port.

## Evidence

- [Vitest](../server/tests) covers sample math, downtime clipping, CSV quoting and formulas, DNS policy, session primitives, HTTP classification, authentication and CRUD. The integration test verifies a 409 during an active lease, a discarded stale result, one incident after two failures, recovery, 50% sampled uptime, four exports, foreign ID rejection, expiry reclaim and isolation of 168 seeded records.
- [Playwright](../tests/lifecycle.spec.ts) covers registration, logout, login, creation, threshold edit, slow and failed checks, incident actions, live second tab, recovery, notifications, analytics, download, dark mode, a 390-pixel viewport and Swagger. Extra services are created through authenticated API requests to the same simulator. [Recording](../screenshots/lifecycle.webm) uses a separate fixed-size pass through the same running UI, with a disposable account created through the API and longer pauses during the incident. It focuses on the monitoring lifecycle.
- The test demonstrates observed behaviour. External third-party HTTP targets, sustained load, forced network reconnects, every browser engine and production deployment were not tested.

## Defects and reruns

The initial offline install lacked cached packages. Normal npm ci succeeded. A MongoDB test dependency caused two critical audit findings. Upgrading the launcher to 12.1.0 fixed the dependency tree. An early driver import failed while dependencies changed. A fresh binary and repeat ping succeeded. ESLint caught a control-character expression. TypeScript caught nullable results and mixed chart data types. Playwright first lacked its FFmpeg revision, then timed out locating the registration form. The matching FFmpeg binary was installed and cache clearing was restricted to workspace queries. Repeated browser tests passed after those changes. Chart splitting removed the initial bundle warning.
