// Test app only; install.sh merges blogMiddlewares into the host middleware.
import { defineMiddlewares } from "@medusajs/framework/http"
import { blogMiddlewares } from "../blog-middlewares"

export default defineMiddlewares({ routes: blogMiddlewares })
