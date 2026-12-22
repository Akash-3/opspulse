const endpoints = [
  "GET health",
  "POST auth/register name email password",
  "POST auth/login email password",
  "POST auth/logout",
  "POST auth/refresh",
  "GET users/me",
  "PATCH users/me name theme",
  "POST users/password currentPassword newPassword",
  "GET users/sessions",
  "DELETE users/sessions",
  "GET services",
  "POST services name url demo method expected interval timeout threshold environment category tags enabled description",
  "GET services/{id}",
  "PATCH services/{id} name url demo method expected interval timeout threshold environment category tags enabled description",
  "DELETE services/{id}",
  "POST services/{id}/demo mode",
  "POST services/{id}/checks",
  "GET services/{id}/checks",
  "GET incidents",
  "GET incidents/{id}",
  "PATCH incidents/{id} status note",
  "GET analytics",
  "GET reports/{kind}",
  "GET notifications",
  "PATCH notifications",
  "PATCH notifications/{id} read",
  "GET activity",
];
const paths: Record<string, Record<string, unknown>> = {};
for (const line of endpoints) {
  const [method = "", path = "", ...fields] = line.split(" ");
  const parameters: object[] = [];
  if (path.includes("{id}"))
    parameters.push({
      name: "id",
      in: "path",
      required: true,
      schema: { type: "string" },
    });
  if (path.includes("{kind}"))
    parameters.push({
      name: "kind",
      in: "path",
      required: true,
      schema: {
        type: "string",
        enum: ["checks", "incidents", "availability", "response"],
      },
    });
  if (method === "GET") {
    const names =
      path === "services"
        ? ["page", "limit", "search", "state", "sort"]
        : path === "incidents"
          ? ["page", "limit", "service", "active"]
          : path.endsWith("checks")
            ? ["page", "limit", "from", "to"]
            : path === "analytics" || path.includes("reports")
              ? ["from", "to", "source", "service"]
              : ["notifications", "activity"].includes(path)
                ? ["page", "limit"]
                : [];
    for (const name of names)
      parameters.push({ name, in: "query", schema: { type: "string" } });
  }
  const properties = Object.fromEntries(
    fields.map((f) => [
      f,
      f === "tags"
        ? { type: "array", items: { type: "string" } }
        : {
            type: ["demo", "enabled", "read"].includes(f)
              ? "boolean"
              : ["expected", "interval", "timeout", "threshold"].includes(f)
                ? "integer"
                : "string",
          },
    ]),
  );
  const requestBody = fields.length
    ? {
        content: {
          "application/json": { schema: { type: "object", properties } },
        },
      }
    : undefined;
  const item = (paths["/" + path] ??= {});
  item[method.toLowerCase()] = {
    tags: [path.split("/")[0]],
    parameters,
    requestBody,
    responses: {
      [line.startsWith("POST services ") ||
      (line.endsWith("/checks") && method === "POST") ||
      path === "auth/register"
        ? 201
        : 200]: { description: "Success" },
      400: { description: "Invalid request" },
      401: { description: "Sign in required" },
      404: { description: "Not found" },
      409: { description: "Conflict" },
    },
  };
}
export const spec = {
  openapi: "3.0.3",
  info: {
    title: "OpsPulse API",
    version: "1.0.0",
    description:
      "Sign in via auth/login to set the session cookie. Use UTC ISO timestamps for date filters.",
  },
  servers: [{ url: "/api/v1" }],
  paths,
};
