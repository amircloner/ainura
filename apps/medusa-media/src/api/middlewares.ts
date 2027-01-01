// Test app only; the installer merges the same rules into the host middleware.
import { defineMiddlewares } from "@medusajs/framework/http"
import { mediaMiddlewares } from "../media-middlewares"

export default defineMiddlewares({ routes: mediaMiddlewares })
