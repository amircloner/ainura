import { moduleProviderLoader } from "@medusajs/framework/modules-sdk"
import type { LoaderOptions, ModuleProvider } from "@medusajs/framework/types"
import { Module } from "@medusajs/framework/utils"
import MediaLibraryService from "./service"

export default Module("mediaLibrary", {
  service: MediaLibraryService,
  loaders: [
    async ({
      container,
      options,
    }: LoaderOptions<{ providers: ModuleProvider[] }>) => {
      await moduleProviderLoader({ container, providers: options!.providers })
    },
  ],
})
