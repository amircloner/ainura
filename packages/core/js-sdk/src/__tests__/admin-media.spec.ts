import type { HttpTypes } from "@medusajs/types"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import Medusa from "../index.js"

const baseUrl = "https://example.com"
const url = `${baseUrl}/admin/media`
const sdk = new Medusa({ baseUrl })
const server = setupServer(http.all("*", () => HttpResponse.error()))
const folder = { id: "folder_1", name: "Catalog" }
const media: HttpTypes.AdminMedia = {
  id: "media_1",
  url: "https://cdn.example.com/bag.png",
  filename: "bag.png",
  mime_type: "image/png",
  kind: "image",
  size: 3,
  title: "Bag",
  alt: "Brown bag",
  description: "",
  tags: ["leather"],
  folder_id: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  trashed_at: null,
}

describe("sdk.admin.media", () => {
  beforeAll(() => server.listen())
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())

  it("serializes filters, including MIME arrays, false and zero", async () => {
    const query: HttpTypes.AdminMediaListParams = {
      q: "bag & belt",
      kind: "image",
      from: media.created_at,
      to: "2026-02-01T00:00:00.000Z",
      folder_id: folder.id,
      tag: "leather",
      trash: false,
      limit: 10,
      offset: 0,
      mime_type: ["image/png", "image/jpeg"],
    }
    const response: HttpTypes.AdminMediaListResponse = {
      media: [media],
      count: 1,
      limit: 10,
      offset: 0,
      folders: [folder],
    }
    let params: unknown
    server.use(
      http.get(url, ({ request }) => {
        params = Object.fromEntries(new URL(request.url).searchParams)
        return HttpResponse.json(response)
      })
    )

    expect(await sdk.admin.media.list(query)).toEqual(response)
    expect(params).toEqual({
      q: query.q,
      kind: query.kind,
      from: query.from,
      to: query.to,
      folder_id: folder.id,
      tag: query.tag,
      trash: "false",
      limit: "10",
      offset: "0",
      "mime_type[0]": "image/png",
      "mime_type[1]": "image/jpeg",
    })
  })

  it("retrieves usage alongside a media item", async () => {
    const usage = [{ resource: "product", id: "prod_1", label: "Bag" }]
    server.use(
      http.get(`${url}/${media.id}`, () => HttpResponse.json({ media, usage }))
    )
    expect(await sdk.admin.media.retrieve(media.id)).toEqual({ media, usage })
  })

  let posted: Request
  function mockPost(path: string, response: object) {
    server.use(
      http.post(path, ({ request }) => {
        posted = request
        return HttpResponse.json(response)
      })
    )
  }

  it.each([undefined, folder.id])(
    "uploads one file with folder_id %s",
    async (folder_id) => {
      const file = new File(["bag"], media.filename, { type: media.mime_type })
      const upload_id = "bb362044-1160-46de-a10e-583e63d4024c"
      mockPost(url, { media })

      const result = await sdk.admin.media.create({
        file,
        upload_id,
        folder_id,
      })
      expect(result).toEqual({ media })
      expect(posted.headers.get("content-type")).toMatch(
        /^multipart\/form-data; boundary=/
      )
      const data = await posted.formData()
      expect(data.getAll("file")).toHaveLength(1)
      const uploaded = data.get("file") as File
      expect(uploaded.name).toBe(file.name)
      expect(uploaded.type).toBe(file.type)
      expect(await uploaded.text()).toBe("bag")
      expect(data.get("upload_id")).toBe(upload_id)
      expect(data.get("folder_id")).toBe(folder_id ?? null)
    }
  )

  it("updates metadata and clears the folder with JSON null", async () => {
    const body: HttpTypes.AdminUpdateMedia = {
      title: "New bag",
      alt: "",
      description: "Leather bag",
      tags: [],
      folder_id: null,
    }
    const response = { media: { ...media, ...body } }
    mockPost(`${url}/${media.id}`, response)
    expect(await sdk.admin.media.update(media.id, body)).toEqual(response)
    expect(await posted.json()).toEqual(body)
  })

  it("creates a named folder", async () => {
    const body = { name: folder.name }
    mockPost(`${url}/folders`, { folder })
    expect(await sdk.admin.media.createFolder(body)).toEqual({ folder })
    expect(await posted.json()).toEqual(body)
  })

  it("preserves per-item batch results", async () => {
    const body: HttpTypes.AdminMediaBatch = {
      ids: [media.id, "media_2", "media_3"],
      action: "trash",
    }
    const response: HttpTypes.AdminMediaBatchResponse = {
      results: [
        { id: media.id, status: "ok" },
        { id: "media_2", status: "in_use" },
        { id: "media_3", status: "not_found" },
      ],
    }
    mockPost(`${url}/batch`, response)
    expect(await sdk.admin.media.batch(body)).toEqual(response)
    expect(await posted.json()).toEqual(body)
  })

  it.each<HttpTypes.AdminMediaBatch>([
    { ids: [media.id], action: "restore" },
    { ids: [media.id], action: "move", folder_id: folder.id },
    { ids: [media.id], action: "move", folder_id: null },
  ])("sends $action with folder_id $folder_id", async (body) => {
    const response = { results: [{ id: media.id, status: "ok" }] }
    mockPost(`${url}/batch`, response)
    expect(await sdk.admin.media.batch(body)).toEqual(response)
    expect(await posted.json()).toEqual(body)
  })
})
