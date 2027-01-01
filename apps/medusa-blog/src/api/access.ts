import { isGranted, listRolePermissions } from "@medusajs/framework"
import { type AuthenticatedMedusaRequest, resolveRoles } from "@medusajs/framework/http"
import { MedusaModule } from "@medusajs/framework/modules-sdk"
import type { HttpTypes } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { BLOG_POLICIES } from "../types/rbac"

async function permissions(req: AuthenticatedMedusaRequest) {
  if (!MedusaModule.isInstalled(Modules.RBAC)) {
    const listed = (ids?: string) => ids?.split(",").some((id) => id.trim() === req.auth_context.actor_id)
    if (listed(process.env.BLOG_ADMIN_USER_IDS)) return ["*:*"]
    return listed(process.env.BLOG_AUTHOR_USER_IDS) ? ["blog_post:*", "product:read"] : []
  }

  const context = req.rbac_context
  if (context?.permissions) return context.permissions
  const roles = context?.role_ids ?? await resolveRoles({
    authContext: req.auth_context,
    container: req.scope,
    scope: context?.scope,
  })
  return listRolePermissions({ roles, container: req.scope })
}

export async function blogActor(
  req: AuthenticatedMedusaRequest,
  required?: keyof typeof BLOG_POLICIES | "terms"
) {
  const id = req.auth_context?.actor_id
  if (!id || req.auth_context.actor_type !== "user") {
    throw new MedusaError(MedusaError.Types.FORBIDDEN, "Admin user required")
  }
  const grants = new Set(await permissions(req))
  const can = (key: keyof typeof BLOG_POLICIES) => {
    const { resource, operation } = BLOG_POLICIES[key]
    return isGranted(grants, resource, operation)
  }
  const access: HttpTypes.AdminBlogAccess = {
    read: can("read"),
    create: can("create"),
    update: can("update"),
    delete: can("delete"),
    any: can("any"),
    publish: can("update") && can("publish"),
    taxonomy: can("taxonomy"),
    comments: can("comments"),
    products: isGranted(grants, "product", "read"),
  }
  if (required && !(required === "terms" ? access.read || access.taxonomy : access[required])) {
    throw new MedusaError(MedusaError.Types.FORBIDDEN, "Insufficient blog permissions")
  }
  return { id, access }
}
