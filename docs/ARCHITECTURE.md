# Architecture

The Vite client uses React Router for navigation. TanStack Query owns server state. The shared API helper retries an expired request once after rotating the refresh cookie. Socket.IO sends a small change signal to the owner's room. Queries fetch the committed state through authenticated REST, including on reconnect. This avoids maintaining two sources of dashboard data.

The Express process starts the scheduler after MongoDB connects and builds the indexes. A service's next due date survives restarts. The loop runs every two seconds, claims up to six slots per process and shares those slots with manual checks. A successful claim sets a random lease ID and a 45-second deadline. The HTTP timeout cannot exceed 15 seconds. The next check is scheduled from completion, so slow calls do not stack.

```mermaid
flowchart TD
  A[Due monitor or manual check] --> B{Enabled and lease available?}
  B -->|No| C[Skip or return conflict]
  B -->|Yes| D[Acquire lease atomically]
  D --> E[Validate DNS and pin public IPv4 or select fixed demo probe]
  E --> F[Measure through response headers]
  F --> G{Same lease and configuration version?}
  G -->|No| H[Discard stale observation]
  G -->|Yes| I[Commit service, sample, incident and alerts together]
  I --> J[Notify owner and reload queries]
```

## Incident state

```mermaid
stateDiagram-v2
  [*] --> Open: first failed check
  Open --> Acknowledged: operator
  Acknowledged --> Investigating: operator
  Open --> Resolved: recovery or manual close
  Acknowledged --> Resolved: recovery or manual close
  Investigating --> Resolved: recovery or manual close
  Resolved --> [*]
```

Further failures update the count, reason and last failure time without changing operator progress. A successful but slow response resolves an outage and sets Degraded. Removing the monitor closes its open incident. Pausing does not imply recovery. The incident clock continues until resolution. Manual closure can be followed by a new incident if the endpoint is still unavailable.

## Measurement

For the selected UTC interval, uptime is 100 × responses with the expected code / all recorded attempts. A slow expected response is a success. Mean elapsed milliseconds includes unsuccessful attempts. No samples produces null. Time is measured from before DNS until headers or error, excluding body transfer. Totals weight each observation equally, so frequently checked services contribute more.

Downtime sums the intersection of each outage with the range, ending ongoing incidents at the current time. Two simultaneously unavailable services accumulate two service-minutes per minute. Live service counts are current. Time filters affect history. The first chart shows individual samples when only one bucket is populated. Longer spans use UTC hours up to two days and UTC days thereafter. The client displays local timestamps. Gaps mean no observation.
