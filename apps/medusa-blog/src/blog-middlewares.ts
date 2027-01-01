import {
  authenticate,
  authorize,
  type AuthenticatedMedusaRequest,
  type MedusaNextFunction,
  type MedusaResponse,
  type MiddlewareRoute,
} from "@medusajs/framework/http"
import { blogActor } from "./api/access"
import { BLOG_POLICIES } from "./types/rbac"

const guard = (key: keyof typeof BLOG_POLICIES) => authorize([BLOG_POLICIES[key]])

const termsRead = async (
  req: AuthenticatedMedusaRequest,
  _res: MedusaResponse,
  next: MedusaNextFunction
) => {
  await blogActor(req, "terms")
  next()
}

export const blogMiddlewares: MiddlewareRoute[] = [
  {
    matcher: "/admin/blog",
    middlewares: [authenticate("user", ["session", "bearer"])],
  },
  {
    matcher: "/admin/blog/*",
    middlewares: [authenticate("user", ["session", "bearer"])],
  },
  { matcher: "/admin/blog/access", methods: ["GET"], middlewares: [] },
  { matcher: "/admin/blog/posts", methods: ["GET"], middlewares: [guard("read")] },
  { matcher: "/admin/blog/posts", methods: ["POST"], middlewares: [guard("create")] },
  { matcher: "/admin/blog/posts/:id", methods: ["GET"], middlewares: [guard("read")] },
  { matcher: "/admin/blog/posts/:id", methods: ["POST"], middlewares: [guard("update")] },
  {
    matcher: "/admin/blog/posts/:id/preview",
    methods: ["GET"],
    middlewares: [guard("read")],
  },
  {
    matcher: "/admin/blog/posts/:id/revisions",
    methods: ["GET"],
    middlewares: [guard("read")],
  },
  {
    matcher: "/admin/blog/posts/:id/publish",
    methods: ["POST"],
    middlewares: [guard("update"), guard("publish")],
  },
  {
    matcher: "/admin/blog/posts/:id/schedule",
    methods: ["POST"],
    middlewares: [guard("update"), guard("publish")],
  },
  {
    matcher: "/admin/blog/posts/:id/unpublish",
    methods: ["POST"],
    middlewares: [guard("update"), guard("publish")],
  },
  {
    matcher: "/admin/blog/posts/:id/cancel-schedule",
    methods: ["POST"],
    middlewares: [guard("update"), guard("publish")],
  },
  {
    matcher: "/admin/blog/posts/:id/trash",
    methods: ["POST"],
    middlewares: [guard("delete")],
  },
  {
    matcher: "/admin/blog/posts/:id/restore",
    methods: ["POST"],
    middlewares: [guard("update")],
  },
  {
    matcher: "/admin/blog/posts/:id/restore-revision",
    methods: ["POST"],
    middlewares: [guard("update")],
  },
  {
    matcher: "/admin/blog/categories",
    methods: ["GET"],
    middlewares: [termsRead],
  },
  {
    matcher: "/admin/blog/categories",
    methods: ["POST"],
    middlewares: [guard("taxonomy")],
  },
  {
    matcher: "/admin/blog/categories/:id",
    methods: ["POST"],
    middlewares: [guard("taxonomy")],
  },
  {
    matcher: "/admin/blog/categories/:id",
    methods: ["DELETE"],
    middlewares: [guard("taxonomy")],
  },
  { matcher: "/admin/blog/tags", methods: ["GET"], middlewares: [termsRead] },
  { matcher: "/admin/blog/tags", methods: ["POST"], middlewares: [guard("taxonomy")] },
  {
    matcher: "/admin/blog/tags/:id",
    methods: ["POST"],
    middlewares: [guard("taxonomy")],
  },
  {
    matcher: "/admin/blog/tags/:id",
    methods: ["DELETE"],
    middlewares: [guard("taxonomy")],
  },
  {
    matcher: "/admin/blog/comments",
    methods: ["GET"],
    middlewares: [guard("comments")],
  },
  {
    matcher: "/admin/blog/comments/:id",
    methods: ["POST"],
    middlewares: [guard("comments")],
  },
  {
    matcher: "/store/blog/posts/:slug/comments",
    methods: ["POST"],
    middlewares: [authenticate("customer", ["session", "bearer"])],
  },
]
