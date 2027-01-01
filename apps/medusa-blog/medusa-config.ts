// Disposable CLI and HTTP test host. Not copied by install.sh.
import { defineConfig } from "@medusajs/framework/utils"
import { setTestLicense } from "@medusajs/test-utils"

if (process.env.NODE_ENV !== "test" || process.env.BLOG_DISPOSABLE_TEST !== "1") {
  throw new Error("Disposable blog test app only")
}
const rbac = process.env.ENABLE_RBAC_MODULE === "true"
if (rbac) setTestLicense(["rbac"])

export default defineConfig({
  admin: { disable: true },
  projectConfig: {
    databaseUrl: "postgres://postgres:blog-test-only@127.0.0.1:55473/blog_test",
    databaseDriverOptions: { connection: { ssl: false } },
    http: {
      storeCors: "http://127.0.0.1:44173",
      adminCors: "http://127.0.0.1:44175",
      authCors: "http://127.0.0.1:44175,http://127.0.0.1:44173",
      jwtSecret: "blog-test-only",
      cookieSecret: "blog-test-only",
    },
  },
  modules: [
    { resolve: "./src/modules/blog" },
    ...(rbac ? [{ resolve: "@medusajs/medusa/rbac" }] : []),
  ],
})
