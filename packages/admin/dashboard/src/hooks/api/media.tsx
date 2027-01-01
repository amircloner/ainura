import type { HttpTypes } from "@medusajs/types"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { sdk } from "../../lib/client"
import { queryKeysFactory } from "../../lib/query-key-factory"

const mediaKeys = queryKeysFactory("media")

export const useMediaList = (query: HttpTypes.AdminMediaListParams) => {
  const { data, ...rest } = useQuery({
    queryKey: mediaKeys.list(query),
    queryFn: () => sdk.admin.media.list(query),
    enabled: query.mime_type?.length !== 0,
    staleTime: 0,
  })
  return { ...data, ...rest }
}

export const useMedia = (id: string) => {
  const { data, ...rest } = useQuery({
    queryKey: mediaKeys.detail(id),
    queryFn: () => sdk.admin.media.retrieve(id),
    gcTime: 0,
  })
  return { ...data, ...rest }
}

export type MediaUpload = {
  request: HttpTypes.AdminCreateMedia
  status: "queued" | "uploading" | "uploaded" | "invalidFile" | "failed"
  error?: string
}

export const useUploadMedia = (onChange: (job: MediaUpload) => void) => {
  const client = useQueryClient()
  return useMutation({
    gcTime: 0,
    mutationFn: async (jobs: MediaUpload[]) => {
      const pending = jobs.entries()
      const uploaded: HttpTypes.AdminMedia[] = []
      // Each worker takes one file at a time from the shared iterator.
      async function worker() {
        for (const [index, { request }] of pending) {
          onChange({ request, status: "uploading" })
          try {
            const { media } = await sdk.admin.media.create(request)
            uploaded[index] = media
            onChange({ request, status: "uploaded" })
          } catch (error) {
            onChange({
              request,
              status: "failed",
              error: error instanceof Error ? error.message : String(error),
            })
          }
        }
      }
      await Promise.all(Array.from({ length: 3 }, worker))
      return uploaded.filter(Boolean)
    },
    onSuccess: () => client.invalidateQueries({ queryKey: mediaKeys.lists() }),
  })
}

export const useCreateMediaFolder = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => sdk.admin.media.createFolder({ name }),
    onSuccess: () => client.invalidateQueries({ queryKey: mediaKeys.lists() }),
  })
}

export const useUpdateMedia = (id: string) => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: HttpTypes.AdminUpdateMedia) =>
      sdk.admin.media.update(id, body),
    onSuccess: () => client.invalidateQueries({ queryKey: mediaKeys.all }),
  })
}

export const useMediaBatch = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: HttpTypes.AdminMediaBatch) =>
      sdk.admin.media.batch(body),
    onSuccess: () => client.invalidateQueries({ queryKey: mediaKeys.all }),
  })
}
