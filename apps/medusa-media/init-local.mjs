import { randomBytes } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"

const local = new URL("../../../ainura-app/.local/", import.meta.url)
mkdirSync(new URL("media/", local), { mode: 0o700, recursive: true })

function initialize(file, lines) {
  try {
    writeFileSync(new URL(file, local), lines.join("\n") + "\n", {
      mode: 0o600,
      flag: "wx",
    })
  } catch (error) {
    if (error.code !== "EEXIST") throw error
  }
}

initialize("minio.env", [
  "MINIO_ROOT_USER=ainura-local",
  `MINIO_ROOT_PASSWORD=${randomBytes(32).toString("hex")}`,
])
initialize("media/.env", [
  "SILO_ENDPOINT=http://127.0.0.1:9010",
  "SILO_FILE_URL=http://127.0.0.1:9010/ainura-media",
  "SILO_BUCKET=ainura-media",
  "SILO_REGION=us-east-1",
  "SILO_FORCE_PATH_STYLE=true",
  "SILO_ACCESS_KEY_ID=ainura-uploader",
  `SILO_SECRET_ACCESS_KEY=${randomBytes(32).toString("hex")}`,
])
