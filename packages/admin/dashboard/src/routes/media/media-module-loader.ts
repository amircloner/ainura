import { FetchError } from "@medusajs/js-sdk"
import { isModuleInstalled, modulesQueryOptions } from "../../hooks/api/modules"
import { queryClient } from "../../lib/query-client"

export const mediaModuleLoader = async () => {
  const { modules } = await queryClient.ensureQueryData(modulesQueryOptions)
  if (!isModuleInstalled(modules, "mediaLibrary")) {
    throw new FetchError("Media Library is not installed", "Not Found", 404)
  }
  return null
}
