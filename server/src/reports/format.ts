type Cell = string | number | boolean | Date | null | undefined;
function encode(value: Cell) {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  if (
    typeof value === "string" &&
    /^(?:[\t\r\n]|[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠])/u.test(text)
  )
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function csvRow(values: readonly Cell[]) {
  return values.map(encode).join(",") + "\r\n";
}
export function summarize(samples: number, successes: number, totalMs: number) {
  if (
    !Number.isSafeInteger(samples) ||
    !Number.isSafeInteger(successes) ||
    successes < 0 ||
    successes > samples ||
    !Number.isFinite(totalMs) ||
    totalMs < 0
  )
    throw new RangeError("Invalid monitoring totals");
  return {
    samples,
    uptime: samples ? Number(((100 * successes) / samples).toFixed(3)) : null,
    averageMs: samples ? Math.round(totalMs / samples) : null,
  };
}
export function overlapMs(
  start: Date,
  end: Date | null,
  from: Date,
  to: Date,
  now = new Date(),
) {
  return Math.max(
    0,
    Math.min(+(end ?? now), +to, +now) - Math.max(+start, +from),
  );
}
