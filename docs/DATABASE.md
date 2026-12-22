# MongoDB storage

See [models.ts](../server/src/models.ts). A replica set is required for transactions. Standalone mongod instances cannot commit monitoring results.

```mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o| Preference : selects
  User ||--o{ Service : owns
  Service ||--o{ Check : measures
  Service ||--o{ Incident : affects
  User ||--o{ Notification : receives
  User ||--o{ Activity : performs
  Incident o|--o{ Notification : links
```

| Collection    | Data and invariants                                                                                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users         | Unique normalized email, name and bcrypt digest                                                                                                                         |
| preferences   | Unique owner and light or dark theme                                                                                                                                    |
| sessions      | Owner, unique token digest, absolute expiry with TTL cleanup                                                                                                            |
| services      | Owner, HTTP policy, state, schedule, lease, version, removal flag. Indexed by owner and name, and by enabled and next                                                   |
| checks        | Owner, service ObjectId, configuration snapshot, timestamps, latency, outcome, source. Owner/time and owner/service/time indexes, 90-day TTL                            |
| incidents     | Owner, service, captured name and URL, severity, failure count, active flag, start and resolution dates, embedded timeline. Unique owner/service pair only while active |
| notifications | Owner, optional related IDs, read flag and message                                                                                                                      |
| activities    | Owner, action and entity references. Indexed like notifications by owner and creation time                                                                              |

All schemas use Mongoose timestamps. TTL cleanup is asynchronous. The session guard checks expiry on every authenticated request. Service deletion is logical. Historical exports retain the original names. Analysis groups by stable service ID and uses the newest name in the window. No credentials belong in monitored URLs. The seed script adds only marked checks and refuses to append a second batch to the same monitor.
