/** A public file in the media library. */
export interface AdminMedia {
  /** The library ID, not a storage key or product image ID. */
  id: string
  url: string
  filename: string
  mime_type: string
  kind: "image" | "audio" | "video" | "pdf"
  /** File size in bytes. */
  size: number
  title: string
  alt: string
  description: string
  tags: string[]
  folder_id: string | null
  created_at: string
  updated_at: string
  /** Trashing a file does not revoke its public URL. */
  trashed_at: string | null
}

export interface AdminMediaFolder {
  id: string
  name: string
}

/** A resource referencing the file that the current admin can read. */
export interface AdminMediaUsage {
  resource: string
  id: string
  label: string
}

export interface AdminMediaListParams {
  q?: string
  kind?: AdminMedia["kind"]
  /** Start of the date range in ISO 8601 format. */
  from?: string
  /** End of the date range in ISO 8601 format. */
  to?: string
  folder_id?: string
  tag?: string
  trash?: boolean
  limit?: number
  offset?: number
  mime_type?: string[]
}

export interface AdminCreateMedia {
  file: File
  /** A UUID unique to this upload. Reuse it when retrying the same file. */
  upload_id: string
  folder_id?: string
}

export interface AdminUpdateMedia {
  title?: string
  alt?: string
  description?: string
  tags?: string[]
  /** Set to null to remove the file from its folder. */
  folder_id?: string | null
}

export interface AdminCreateMediaFolder {
  name: string
}

export interface AdminMediaBatch {
  ids: string[]
  action: "trash" | "restore" | "move"
  /** Destination for a move. Use null to clear the folder. */
  folder_id?: string | null
}

export interface AdminMediaListResponse {
  media: AdminMedia[]
  count: number
  limit: number
  offset: number
  folders: AdminMediaFolder[]
}

export interface AdminMediaResponse {
  media: AdminMedia
}

export interface AdminMediaDetailResponse extends AdminMediaResponse {
  usage: AdminMediaUsage[]
}

export interface AdminMediaFolderResponse {
  folder: AdminMediaFolder
}

export interface AdminMediaBatchResponse {
  results: {
    id: string
    status: "ok" | "in_use" | "not_found"
  }[]
}
