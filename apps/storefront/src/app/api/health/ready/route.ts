import {
  getStorefrontPool,
  resolveAllStorefrontDbUrls,
} from "../../../../lib/server/pg.ts"

export const runtime = "nodejs"

type CheckResult = {
  ok: boolean
  latency_ms: number
  error?: string
}

async function withTimeout<T>(work: Promise<T>, timeoutMs = 2000): Promise<T> {
  // Prevent late rejections after timeout from crashing Node with unhandledRejection.
  work.catch(() => undefined)
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function checkPostgres(url: string): Promise<CheckResult> {
  const started = Date.now()
  try {
    const pool = getStorefrontPool(url)
    await withTimeout(pool.query("SELECT 1"), 2000)
    return { ok: true, latency_ms: Date.now() - started }
  } catch (error) {
    return {
      ok: false,
      latency_ms: Date.now() - started,
      error:
        error instanceof Error && error.message === "timeout"
          ? "timeout"
          : "unavailable",
    }
  }
}

async function checkBackend(origin: string): Promise<CheckResult> {
  const started = Date.now()
  try {
    const response = await fetch(new URL("/health", origin), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    })
    return {
      ok: response.ok,
      latency_ms: Date.now() - started,
      ...(response.ok ? {} : { error: `http_${response.status}` }),
    }
  } catch {
    return {
      ok: false,
      latency_ms: Date.now() - started,
      error: "unavailable",
    }
  }
}

export async function GET() {
  const checks: Record<string, CheckResult> = {}
  const tasks: Array<Promise<void>> = []

  const dbUrls = resolveAllStorefrontDbUrls()

  if (dbUrls.length > 0) {
    tasks.push(
      Promise.all(dbUrls.map((url) => checkPostgres(url))).then((results) => {
        const failed = results.find((result) => !result.ok)
        checks.postgres =
          failed ?? {
            ok: true,
            latency_ms: Math.max(...results.map((result) => result.latency_ms)),
          }
      })
    )
  } else if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_LOCAL_SQLITE !== "true"
  ) {
    checks.postgres = { ok: false, latency_ms: 0, error: "not_configured" }
  }

  const backendUrl =
    process.env.STOREFRONT_BACKEND_HEALTH_URL?.trim() ||
    process.env.OTP_MEDUSA_URL?.trim() ||
    process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL?.trim()
  if (backendUrl) {
    tasks.push(
      checkBackend(backendUrl).then((result) => {
        checks.backend = result
      })
    )
  }

  await Promise.all(tasks)

  const healthy =
    Object.keys(checks).length > 0 &&
    Object.values(checks).every((check) => check.ok)

  return Response.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
    },
    {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
