import {
  authorize,
  authorizeIfNecessary,
  type MiddlewareRoute,
} from "@medusajs/framework/http"
import { PolicyOperation } from "@medusajs/framework/utils"

const read = authorize([{ resource: "file", operation: PolicyOperation.read }])
const create = authorize([
  { resource: "file", operation: PolicyOperation.create },
])

export const mediaMiddlewares: MiddlewareRoute[] = [
  { matcher: "/admin/media", methods: ["GET"], middlewares: [read] },
  { matcher: "/admin/media", methods: ["POST"], middlewares: [read, create] },
  { matcher: "/admin/media/:id", methods: ["GET"], middlewares: [read] },
  {
    matcher: "/admin/media/folders",
    methods: ["POST"],
    middlewares: [read, create],
  },
  {
    matcher: "/admin/media/batch",
    methods: ["POST"],
    middlewares: [
      read,
      authorizeIfNecessary<{ action: string }>(
        (req) => req.body?.action === "trash",
        [{ resource: "file", operation: PolicyOperation.delete }]
      ),
      authorizeIfNecessary<{ action: string }>(
        (req) => req.body?.action !== "trash",
        [{ resource: "file", operation: PolicyOperation.update }]
      ),
    ],
  },
  {
    matcher: "/admin/media/:id",
    methods: ["POST"],
    middlewares: [
      authorizeIfNecessary(
        (req) => !["batch", "folders"].includes(req.params.id.toLowerCase()),
        [
          {
            resource: "file",
            operation: [PolicyOperation.read, PolicyOperation.update],
          },
        ]
      ),
    ],
  },
]
