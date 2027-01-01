import { FetchError } from "@medusajs/js-sdk"
import { isModuleInstalled, modulesQueryOptions } from "../../hooks/api/modules"
import { queryClient } from "../../lib/query-client"

export const blogModuleLoader = async () => {
  const { modules } = await queryClient.ensureQueryData(modulesQueryOptions)
  if (!isModuleInstalled(modules, "blog")) {
    throw new FetchError("Blog module is not installed", "Not Found", 404)
  }
  return null
}
