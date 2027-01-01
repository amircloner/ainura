// Disposable app for schema generation and integration tests only. Never installed.
import { defineConfig } from "@medusajs/framework/utils"
import { setTestLicense } from "@medusajs/test-utils"
import { mediaLibraryModule } from "./src/media-config"

if (
  process.env.NODE_ENV !== "test" ||
  process.env.MEDIA_DISPOSABLE_TEST !== "1"
) {
  throw new Error("Disposable media test app only")
}
setTestLicense(["rbac"])
Object.assign(process.env, {
  SILO_ENDPOINT: "http://127.0.0.1:55470",
  SILO_FILE_URL: "http://127.0.0.1:55470/media-test",
  SILO_REGION: "us-east-1",
  SILO_ACCESS_KEY_ID: "media-test",
  SILO_SECRET_ACCESS_KEY: "media-test-only",
  SILO_BUCKET: "media-test",
  SILO_FORCE_PATH_STYLE: "true",
})
export default defineConfig({
  admin: { disable: true },
  projectConfig: {
    databaseUrl: "postgres://postgres:media-test@127.0.0.1:55469/media_test",
    databaseDriverOptions: { connection: { ssl: false } },
    http: {
      storeCors: "",
      adminCors: "",
      authCors: "",
      jwtSecret: "media-test-only",
      cookieSecret: "media-test-only",
    },
  },
  modules: [mediaLibraryModule(), { resolve: "@medusajs/medusa/rbac" }],
})
