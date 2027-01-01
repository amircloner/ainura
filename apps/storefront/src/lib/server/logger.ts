const LEVEL_RANK: Record<string, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
}

type LogLevel = "error" | "warn" | "info" | "debug"

function activeRank(): number {
  const configured =
    process.env.LOG_LEVEL?.trim().toLowerCase() ||
    (process.env.NODE_ENV === "production" ? "info" : "debug")
  return LEVEL_RANK[configured] ?? LEVEL_RANK.info
}

export function logEvent(
  level: LogLevel,
  event: string,
  fields?: Record<string, string | number | boolean | null>
) {
  if (level !== "error" && (LEVEL_RANK[level] ?? 2) > activeRank()) {
    return
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: process.env.OTEL_SERVICE_NAME?.trim() || "ainura-storefront",
    pid: process.pid,
    event,
    ...fields,
  }
  const stream =
    level === "error" || level === "warn" ? process.stderr : process.stdout
  stream.write(`${JSON.stringify(entry)}\n`)
}
