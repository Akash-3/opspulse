# Operational limits

- The scheduler and API share a process. Six slots bound per-process concurrency, without per-tenant fairness or global target budgets. DNS lookup can finish after timeout but the aborted signal prevents a subsequent connection.
- Socket delivery uses in-process rooms. A reconnect triggers refetch. Multiple API replicas require a shared adapter. Concurrent refreshes across tabs can race.
- Only public DNS names with an IPv4 address and standard HTTP(S) ports are supported. Monitoring measures headers, not application content. A single failed check opens an incident. Sample uptime does not infer availability between checks.
- History is retained for 90 days for checks. Incident timelines and activity are not automatically compacted. Long histories and large CSV exports need pagination or background jobs at higher volumes. A retired monitor remains available in reports but its detail page returns 404.
- The simulator resets on restart. Optional history covers checks only. The local stack uses a single replica-set member with no redundancy. Tests cover Chrome and controlled HTTP, not a cross-browser matrix or live third-party targets.
- Notification delivery is in-app. There is no email, paid hosting, or external status page. Production hardening steps are in SECURITY.md.
