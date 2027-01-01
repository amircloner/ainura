import { execFileSync, spawn } from "node:child_process"
import "../apps/medusa-media/init-local.mjs"

process.env.NODE_ENV = "development"
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "1"

const compose = (...args) =>
  execFileSync("docker", ["compose", ...args], { stdio: "inherit" })

compose(
  "up",
  "-d",
  "--wait",
  "--wait-timeout",
  "90",
  "postgres",
  "redis",
  "minio"
)
compose("run", "--rm", "--no-deps", "media-init")

const backend = spawn(
  "pnpm",
  ["dev", "--host", "127.0.0.1", "--port", "8002"],
  {
    cwd: new URL("../../ainura-app/", import.meta.url),
    stdio: "inherit",
  }
)
const store = spawn(
  "yarn",
  ["workspace", "@ainura/storefront", "dev", "--hostname", "127.0.0.1"],
  { stdio: "inherit" }
)

function stop(code) {
  process.exitCode ??= code ?? 0
  for (const server of [backend, store]) {
    if (server.exitCode === null && !server.killed) server.kill("SIGTERM")
  }
}

for (const server of [backend, store]) {
  server.once("exit", stop)
  server.once("error", (error) => {
    console.error(error.message)
    stop(1)
  })
}
process.once("SIGINT", () => stop(0))
process.once("SIGTERM", () => stop(0))
