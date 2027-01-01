import type { HttpTypes } from "@medusajs/types"
import type { Client } from "../client.js"
import type { ClientHeaders } from "../types.js"

/** Manage public files in the optional media library. */
export class Media {
  /** @ignore */
  constructor(private client: Client) {}

  /**
   * List media and available folders.
   *
   * @example
   * sdk.admin.media.list({ kind: "image", mime_type: ["image/png"] })
   */
  async list(query?: HttpTypes.AdminMediaListParams, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminMediaListResponse>("/admin/media", {
      method: "GET",
      query,
      headers,
    })
  }

  /**
   * Retrieve a file and its usage visible to the current admin.
   *
   * @example
   * sdk.admin.media.retrieve("media_123")
   */
  async retrieve(id: string, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminMediaDetailResponse>(
      `/admin/media/${encodeURIComponent(id)}`,
      { method: "GET", headers }
    )
  }

  /**
   * Upload one public file. Reuse its upload UUID when retrying.
   *
   * @example
   * const upload_id = crypto.randomUUID()
   * sdk.admin.media.create({ file, upload_id })
   */
  async create(input: HttpTypes.AdminCreateMedia, headers?: ClientHeaders) {
    const body = new FormData()
    body.append("upload_id", input.upload_id)
    if (input.folder_id !== undefined) {
      body.append("folder_id", input.folder_id)
    }
    body.append("file", input.file)

    return this.client.fetch<HttpTypes.AdminMediaResponse>("/admin/media", {
      method: "POST",
      headers: { ...headers, "content-type": null },
      body,
    })
  }

  /**
   * Update metadata without changing the file's URL.
   *
   * @example
   * sdk.admin.media.update("media_123", { alt: "Brown bag", tags: ["bags"] })
   */
  async update(
    id: string,
    body: HttpTypes.AdminUpdateMedia,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminMediaResponse>(
      `/admin/media/${encodeURIComponent(id)}`,
      { method: "POST", body, headers }
    )
  }

  /**
   * Create a virtual folder in the media library.
   *
   * @example
   * sdk.admin.media.createFolder({ name: "Catalog" })
   */
  async createFolder(
    body: HttpTypes.AdminCreateMediaFolder,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminMediaFolderResponse>(
      "/admin/media/folders",
      { method: "POST", body, headers }
    )
  }

  /**
   * Trash, restore, or move files. Check each result for skipped files.
   * Trashing a file does not revoke its public URL.
   *
   * @example
   * sdk.admin.media.batch({ ids: ["media_123"], action: "restore" })
   */
  async batch(body: HttpTypes.AdminMediaBatch, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminMediaBatchResponse>(
      "/admin/media/batch",
      { method: "POST", body, headers }
    )
  }
}
