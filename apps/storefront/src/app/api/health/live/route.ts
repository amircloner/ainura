export const runtime = "nodejs"

export async function GET() {
  return Response.json(
    {
      status: "ok",
      uptime_s: Math.floor(process.uptime()),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
