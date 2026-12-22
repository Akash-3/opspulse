# Initial verification

Testing took place on Windows with Node 24.22.1, npm 11.19.1 and Git 2.55.0.

| Check              | Observation                                                                                                                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean installation | An offline attempt lacked cached packages. A normal npm ci in a separate Git archive succeeded.                                                                                                                                   |
| Dependency scan    | The original test launcher pulled in an affected MongoDB driver. After upgrading the launcher to 12.1.0, npm audit reported zero vulnerabilities across the installed tree.                                                       |
| Lint               | ESLint passed on the current files.                                                                                                                                                                                               |
| Type check         | The client configuration passed tsc. No React application or backend build has been tested.                                                                                                                                       |
| HTTP simulator     | Three tests passed. The suite exercised successful and failed requests, isolated scenario changes, rejected unauthorized control calls and weak keys, measured a slow response, and observed automatic recovery after 30 seconds. |
| Container and CI   | Docker was unavailable on PATH. The workflow has not run on GitHub.                                                                                                                                                               |

The simulator tests use the Node test runner for the standalone HTTP process. Vitest, Supertest and Playwright application suites remain outstanding. No uptime, monitoring, authentication or incident behaviour has been verified.

## MongoDB verification

The first launch overlapped a dependency upgrade and failed at Mongoose import with an undefined BSON ByteUtils value. The updated launcher required a fresh binary download, which failed under restricted networking. With network access and the final dependency tree, npm run mongo -- --verify started a single-node MongoDB 8.0.16 replica set on loopback port 27028. Mongoose returned MongoDB ping 1 and the command exited successfully. Application data persistence has not yet been tested.
