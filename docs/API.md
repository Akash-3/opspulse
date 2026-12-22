# REST API

Open [Swagger UI](http://127.0.0.1:5173/api/v1/docs/) after startup. The specification is available at /api/v1/openapi.json. The base path is /api/v1. Use JSON and a cookie-preserving client. Responses contain data, with total on paged collections and unread on notifications. Errors contain error. Exports are CSV attachments.

| Method             | Path                                                     | Purpose                                                                                     |
| ------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| GET                | /health                                                  | MongoDB readiness                                                                           |
| POST               | /auth/register, /auth/login, /auth/refresh, /auth/logout | Name on registration, email and password on both entry routes, cookies for refresh and exit |
| GET, PATCH         | /users/me                                                | Profile, theme and demo capability                                                          |
| POST               | /users/password                                          | currentPassword and newPassword, revokes all sessions                                       |
| GET, DELETE        | /users/sessions                                          | List sessions or revoke other sessions                                                      |
| GET, POST          | /services                                                | Filter by search and state, sort by name, ms or last, or create                             |
| GET, PATCH, DELETE | /services/{id}                                           | Read, update including enabled, or retire                                                   |
| POST               | /services/{id}/demo                                      | Development-only mode change                                                                |
| GET, POST          | /services/{id}/checks                                    | History or synchronous check with empty body                                                |
| GET                | /incidents                                               | Optional service and active filters                                                         |
| GET, PATCH         | /incidents/{id}                                          | Read timeline, send note or status                                                          |
| GET, PATCH         | /notifications                                           | List or mark all read                                                                       |
| PATCH              | /notifications/{id}                                      | Set read boolean                                                                            |
| GET                | /activity                                                | Workspace events                                                                            |
| GET                | /analytics                                               | Aggregate samples and outage windows                                                        |
| GET                | /reports/{kind}                                          | availability, response, incidents or checks                                                 |

Use page starting at 1 and limit from 1 to 100, default 30. Checks, reports and analytics support ISO UTC from inclusive and to exclusive, default 24 hours and maximum 90 days. Analytics and reports accept service and source=live or source=seed. Seed mode excludes incidents.

Example service request for a configured demo stack

```json
{
  "name": "Checkout API",
  "url": "",
  "demo": true,
  "interval": 30,
  "threshold": 750,
  "timeout": 5000,
  "expected": 200,
  "method": "GET"
}
```

A completed check returns 201, including when the monitored endpoint fails. Malformed input returns 400, missing authentication 401, foreign resources 404, paused or occupied leases 409 and capacity limits 429. The first failed observation creates an incident. The default interval is 60 seconds and the minimum is 10 seconds.
