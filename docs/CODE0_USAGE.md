# CodeZero development evidence

All five exchanges took place on 22 December 2026 inside the OpsPulse workspace in Microsoft VS Code using frigga.code0 2.3.7 and OpenRouter Auto (free). CodeZero supplied suggestions. Codex operated the extension, wrote and adapted the implementation and ran verification. The screenshots show the actual chat. No direct CodeZero file edits are claimed.

Before OpenRouter authorization the first prompt returned “OpenRouter is not connected.” The red message remains visible in the first capture. Only the successful retry counts. The first transcript shows a repository listing despite the request for no tools.

## 1. Manual check contract

**22 December 2026** · A manual check must respect ownership and avoid racing the worker.

**Exact prompt**

> OpsPulse uses Express 5, TypeScript and Mongoose. Suggest an owner-scoped POST /api/v1/services/:id/checks handler contract for manual checks, including invalid IDs, paused monitors and worker races. Answer in 90 words, no tools or edits.

**CodeZero recommendation**  
Scope by owner, reject malformed IDs with 400, hide foreign records with 404, return 409 for paused or running monitors and use an atomic lock. It also proposed dryRun and a queued 202 response.

**Decision and implementation**  
Kept the validation and atomic claim. Dropped dryRun and the queue. The synchronous request returns 201 only after saving a check. A lease field keeps health separate from execution.

**Files**  
server/src/routes.ts, server/src/worker.ts

**Independent verification and outcome**  
The API suite verified 400, 404, 409 and 201 responses and exercised an overlapping slow request. Passed.

[VS Code evidence](../screenshots/code0-1.jpg)

## 2. MongoDB incident invariant

**22 December 2026** · Repeated failures and status changes must preserve one outage.

**Exact prompt**

> Suggest a Mongoose partial unique index and transaction plan for keeping one active incident per owner and service across repeated probe failures and recovery. Include history snapshots. Under 90 words, no tools or edits.

**CodeZero recommendation**  
Use a transaction, a partial unique index on serviceId and status with an owner expression, and snapshot state changes.

**Decision and implementation**  
Used a transaction and snapshots. Rejected the proposed literal $owner filter and status key. The Incident collection uniquely indexes owner and service where active equals true. Checks retain configuration, and incident timelines retain operator actions.

**Files**  
server/src/models.ts, server/src/worker.ts

**Independent verification and outcome**  
An attempted second active incident with another status failed with MongoDB code 11000. Two failed probes produced one incident with two failures. Recovery closed it. Passed.

[VS Code evidence](../screenshots/code0-2.jpg)

## 3. Lease recovery

**22 December 2026** · An edited service could receive stale results. A crashed process could leave it locked.

**Exact prompt**

> How should our TypeScript worker bound concurrency, prevent stale writes after a service edit and recover from process crashes? Give concrete Mongo lease logic in 90 words. No tools or edits.

**CodeZero recommendation**  
Claim a versioned lease atomically, check expiry and worker identity, heartbeat at TTL/3 and clean expired lease documents.

**Decision and implementation**  
Kept version checks and expiring claims. The six-slot limit is per process. A unique claim ID and version also guard the commit. No heartbeat is needed for a 15-second maximum probe with a 45-second lease. A TTL deletion on an embedded lease would remove the entire service.

**Files**  
server/src/worker.ts, server/src/routes.ts, server/src/probe.ts

**Independent verification and outcome**  
Editing during a slow check returned 409 without adding a sample. A worker reclaimed an expired simulated crash lease and persisted Degraded. Passed.

[VS Code evidence](../screenshots/code0-3.jpg)

## 4. Live client refresh

**22 December 2026** · Tabs must stay current across checks and reconnects without leaking cached workspace data.

**Exact prompt**

> Suggest a React TanStack Query hook design for Socket.IO event invalidation, reconnect and logout isolation on our dashboard. Under 90 words, no tools or edits.

**CodeZero recommendation**  
Invalidate on events, refetch after reconnect, cancel and remove cached data at logout, and close the socket.

**Decision and implementation**  
Adopted the lifecycle. Replaced the proposed query.invalidate and query.remove calls with TanStack Query v5 QueryClient operations. Clear the workspace prefix so the session observer stays subscribed.

**Files**  
client/src/api.ts, client/src/main.tsx

**Independent verification and outcome**  
Playwright logged out and in, then observed Open and Resolved in a separate tab without a page reload. Passed. No forced network interruption was tested.

[VS Code evidence](../screenshots/code0-4.jpg)

## 5. Recovery test design

**22 December 2026** · A duplicate request and a second failed observation need different assertions.

**Exact prompt**

> Propose a compact Supertest test for a recovery cycle covering repeated failures and ownership, with concrete assertions. Under 100 words. No tools or edits.

**CodeZero recommendation**  
POST a check, assert an active incident, repeat for 409, invalidate the UI and wait roughly 31 seconds for lease expiry.

**Decision and implementation**  
Kept explicit HTTP and incident assertions. Rejected a fixed wait and unconditional duplicate conflict. Only overlapping requests conflict. Sequential failures succeed and increment the count. Added a second owner and explicit recovery.

**Files**  
server/tests/api.test.ts, tests/lifecycle.spec.ts

**Independent verification and outcome**  
Supertest verified foreign reads and writes return 404, scoped exports exclude the other owner, and recovery changes the original record. Playwright verified the live transition. Passed.

[VS Code evidence](../screenshots/code0-5.jpg)
