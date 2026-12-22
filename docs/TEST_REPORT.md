# Initial verification

Testing took place on Windows with Node 24.22.1, npm 11.19.1 and Git 2.55.0.

| Check              | Observation                                                                                                                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean installation | An offline attempt lacked cached packages. A normal npm ci in a separate Git archive succeeded.                                                                                                                                   |
| Dependency scan    | The original test launcher pulled in an affected MongoDB driver. After upgrading the launcher to 12.1.0, npm audit reported zero vulnerabilities across the installed tree.                                                       |
| Lint               | ESLint passed on the current files.                                                                                                                                                                                               |
| Type check         | The client configuration passed tsc. No React application has been tested.                                                                                                                                                        |
| HTTP simulator     | Three tests passed. The suite exercised successful and failed requests, isolated scenario changes, rejected unauthorized control calls and weak keys, measured a slow response, and observed automatic recovery after 30 seconds. |
| Container and CI   | Docker was unavailable on PATH. The workflow has not run on GitHub.                                                                                                                                                               |

The simulator tests use the Node test runner for the standalone HTTP process. Supertest and Playwright application suites remain outstanding. No uptime, monitoring, authentication or incident behaviour has been verified.

## MongoDB verification

The first launch overlapped a dependency upgrade and failed at Mongoose import with an undefined BSON ByteUtils value. The updated launcher required a fresh binary download, which failed under restricted networking. With network access and the final dependency tree, npm run mongo -- --verify started a single-node MongoDB 8.0.16 replica set on loopback port 27028. Mongoose returned MongoDB ping 1 and the command exited successfully. Application data persistence has not yet been tested.

## Standalone server utilities

The server TypeScript build and ESLint passed after replacing an explicit control-character range with a Unicode character class. Vitest passed 38 cases across two files.

- The reporting tests cover empty ranges, sampled uptime, mean latency, clipped downtime, CSV quoting and formula-like input.
- Target-policy tests use injected DNS responses to check private addresses, mixed answers and changes between probes. They do not exercise a network client.
- Credential tests run bcrypt, exercise UTF-8 length limits, check JWT expiry and session claims, and compare refresh token digests. They do not establish a working authentication API.

Run npm test -w server and npm run build -w server to reproduce these checks.
