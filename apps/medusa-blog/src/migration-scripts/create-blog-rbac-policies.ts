import { MedusaModule } from "@medusajs/framework/modules-sdk"
import type { ExecArgs } from "@medusajs/framework/types"
import { buildPolicies, defineFileConfig, Modules } from "@medusajs/framework/utils"
import { createRbacPoliciesWorkflow } from "@medusajs/medusa/core-flows"
import { BLOG_POLICIES } from "../types/rbac"

export default async function createBlogPolicies({ container }: ExecArgs) {
  const policies = Object.values(BLOG_POLICIES).flatMap((entry) => buildPolicies(entry))
  const existing = await container.resolve(Modules.RBAC).listRbacPolicies(
    { key: policies.map((policy) => policy.key) },
    { select: ["key"] }
  )
  const keys = new Set(existing.map((policy) => policy.key))
  const missing = policies.filter((policy) => !keys.has(policy.key))
  if (missing.length) {
    await createRbacPoliciesWorkflow(container).run({ input: { policies: missing } })
  }
}

defineFileConfig({ isDisabled: () => !MedusaModule.isInstalled(Modules.RBAC) })
