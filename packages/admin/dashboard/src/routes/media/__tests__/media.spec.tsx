// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createInstance } from "i18next"
import { I18nextProvider } from "react-i18next"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../i18n/translations/en.json"
import fa from "../../../i18n/translations/fa.json"
import { mediaModuleLoader } from "../media-module-loader"
import { MediaPicker } from "../media-picker"
import { Component as MediaPage } from ".."

const { api, permissions, modules } = vi.hoisted(() => ({
  api: {
    list: vi.fn(),
    retrieve: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    batch: vi.fn(),
    createFolder: vi.fn(),
  },
  permissions: {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
  },
  modules: [] as { key: string }[],
}))

vi.mock("../../../lib/client", () => ({ sdk: { admin: { media: api } } }))
vi.mock("../../../lib/query-client", () => ({
  queryClient: { ensureQueryData: async () => ({ modules }) },
}))
vi.mock("../../../hooks/use-resource-permissions", () => ({
  useResourcePermissions: (resource: string) =>
    resource === "file" ? permissions : {},
}))

const image = {
  id: "photo",
  filename: "photo.jpg",
  mime_type: "image/jpeg",
  kind: "image",
  url: "https://cdn.example.com/photo.jpg",
  title: "",
  description: "",
  alt: "",
  size: 12,
  tags: [],
  folder_id: null,
  created_at: "2026-03-01T00:00:00Z",
  trashed_at: null,
}
const other = { ...image, id: "other", filename: "other.jpg" }
const pdf = {
  ...image,
  id: "book",
  filename: "book.pdf",
  kind: "pdf",
  mime_type: "application/pdf",
}
const page = {
  media: [image, other],
  folders: [{ id: "f1", name: "Catalog" }],
  count: 2,
  offset: 0,
  limit: 24,
}

function show(element: React.ReactNode, language = "en") {
  const i18n = createInstance()
  void i18n.init({
    lng: language,
    resources: { en: { translation: en }, fa: { translation: fa } },
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    </I18nextProvider>
  )
  return userEvent.setup()
}

beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(permissions, {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
  })
  api.list.mockResolvedValue(page)
})
afterEach(cleanup)

describe("media library", () => {
  it("rejects direct URLs without mediaLibrary and hides the picker without file:read", async () => {
    modules.length = 0
    await expect(mediaModuleLoader()).rejects.toMatchObject({ status: 404 })
    modules.push({ key: "mediaLibrary" })
    await expect(mediaModuleLoader()).resolves.toBeNull()
    permissions.canRead = false
    show(
      <>
        <MediaPage />
        <MediaPicker onSelect={vi.fn()} />
      </>
    )
    expect(screen.queryByRole("button")).toBeNull()
    expect(api.list).not.toHaveBeenCalled()
  })

  it("lazily picks only matching live images without upload, form submission or lost focus", async () => {
    api.list.mockResolvedValue({
      ...page,
      media: [
        image,
        other,
        pdf,
        {
          ...image,
          id: "trash",
          filename: "trash.jpg",
          trashed_at: "2026-01-01",
        },
        { ...image, id: "png", filename: "other.png", mime_type: "image/png" },
      ],
    })
    const select = vi.fn()
    const submit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const user = show(
      <form onSubmit={submit}>
        <MediaPicker
          acceptedTypes={["image/jpeg", "application/pdf"]}
          onSelect={select}
        />
      </form>
    )
    const trigger = screen.getByRole("button")
    expect(api.list).not.toHaveBeenCalled()
    await user.click(trigger)
    await user.click(
      await screen.findByRole("button", { name: image.filename })
    )
    expect(api.list).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "image", mime_type: ["image/jpeg"] })
    )
    expect(screen.queryByText(/book.pdf|other.png|trash.jpg/)).toBeNull()
    expect(document.querySelector('input[type="file"]')).toBeNull()
    expect(document.querySelectorAll("form")).toHaveLength(1)
    await user.click(screen.getByRole("button", { name: other.filename }))
    await user.click(screen.getByRole("button", { name: "Select" }))
    expect(select).toHaveBeenCalledWith([other])
    expect(submit).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it("preserves selection order and supports keyboard dismissal in Persian", async () => {
    const select = vi.fn()
    const user = show(<MediaPicker multiple onSelect={select} />, "fa")
    const trigger = screen.getByRole("button")
    await user.click(trigger)
    expect(screen.getByRole("dialog").dir).toBe("rtl")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    await user.keyboard("{Enter}")
    await user.click(
      await screen.findByRole("button", { name: other.filename })
    )
    await user.click(screen.getByRole("button", { name: image.filename }))
    await user.click(screen.getByRole("button", { name: fa.actions.select }))
    expect(select).toHaveBeenCalledWith([other, image])
  })

  it("keeps Enter inside a keybound host and selects only completed compatible uploads", async () => {
    permissions.canCreate = true
    const select = vi.fn()
    const user = show(
      <form
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault()
        }}
      >
        <MediaPicker onSelect={select} />
      </form>
    )
    await user.tab()
    await user.keyboard("{Enter}")
    const input = await screen.findByLabelText<HTMLInputElement>("Upload files")
    expect(input.accept).not.toContain("application/pdf")
    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: "Select",
    })
    const file = new File(["bytes"], "new.jpg", { type: "image/jpeg" })
    api.create
      .mockResolvedValueOnce({ media: pdf })
      .mockResolvedValueOnce({ media: image })
    await user.upload(input, file)
    await screen.findByText("Uploaded")
    expect(submit.disabled).toBe(true)
    await user.upload(input, file)
    await waitFor(() => expect(submit.disabled).toBe(false))
    await user.click(submit)
    expect(select).toHaveBeenCalledWith([image])
  })

  it("retries failed lists, filters inclusive local dates and resets pagination on search", async () => {
    api.list
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValue({ ...page, count: 40 })
    const user = show(<MediaPage />)
    await user.click(await screen.findByRole("button", { name: "Retry" }))
    await user.click(await screen.findByRole("button", { name: "Next" }))
    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 24 })
      )
    )
    await user.selectOptions(screen.getByLabelText("File type"), "image")
    fireEvent.change(screen.getByLabelText("Uploaded from"), {
      target: { value: "2026-03-01" },
    })
    fireEvent.change(screen.getByLabelText("Uploaded through"), {
      target: { value: "2026-03-02" },
    })
    await user.type(screen.getByRole("searchbox"), "sun")
    await user.type(screen.getByLabelText("Tag"), "sale")
    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          q: "sun",
          tag: "sale",
          offset: 0,
          kind: "image",
          from: new Date(2026, 2, 1).toISOString(),
          to: new Date(2026, 2, 2, 23, 59, 59, 999).toISOString(),
        })
      )
    )
  })

  it("never batches hidden files during a pending search", async () => {
    permissions.canDelete = true
    api.list.mockImplementation(async ({ q }) =>
      q ? { ...page, media: [image], count: 1 } : page
    )
    api.batch.mockResolvedValue({ results: [{ id: image.id, status: "ok" }] })
    const user = show(<MediaPage />)
    await screen.findByText(other.filename)
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "photo" },
    })
    expect(screen.queryByRole("button", { name: "Select page" })).toBeNull()
    await waitFor(() => expect(screen.queryByText(other.filename)).toBeNull())
    await user.click(await screen.findByRole("button", { name: "Select page" }))
    await user.click(screen.getByRole("button", { name: "Move to trash" }))
    expect(api.batch).toHaveBeenCalledWith({ ids: [image.id], action: "trash" })
  })

  it("ignores out-of-range calendar years", async () => {
    show(<MediaPage />)
    await screen.findByText(image.filename)
    for (const label of ["Uploaded from", "Uploaded through"]) {
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: "20266-01-01" },
      })
    }
    expect(screen.getByText(image.filename)).toBeTruthy()
    expect(api.list).toHaveBeenCalledTimes(1)
  })

  it("bounds single-file uploads, rejects unsupported files and retries with the original UUID and folder", async () => {
    permissions.canCreate = true
    const finish: (() => void)[] = []
    api.create.mockImplementation(
      () =>
        new Promise((resolve) => finish.push(() => resolve({ media: image })))
    )
    const user = show(<MediaPage />)
    await screen.findByRole("option", { name: "Catalog" })
    await user.selectOptions(screen.getByLabelText("Folder"), "f1")
    const files = [1, 2, 3, 4].map(
      (n) => new File(["bytes"], `${n}.jpg`, { type: "image/jpeg" })
    )
    files.push(new File(["<svg/>"], "icon.svg", { type: "image/svg+xml" }))
    fireEvent.change(screen.getByLabelText("Upload files"), {
      target: { files },
    })
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(3))
    expect(screen.getByRole("progressbar")).toBeTruthy()
    api.create.mockRejectedValueOnce(new Error("Offline"))
    finish.forEach((resolve) => resolve())
    await screen.findByText(/Offline/)
    expect(api.create).toHaveBeenCalledTimes(4)
    const request = api.create.mock.calls[3][0]
    expect(request).toMatchObject({
      file: files[3],
      folder_id: "f1",
      upload_id: expect.stringMatching(/^[\da-f-]{36}$/),
    })
    api.create.mockResolvedValue({ media: image })
    await user.selectOptions(screen.getByLabelText("Folder"), "")
    await user.click(screen.getByRole("button", { name: "Retry" }))
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(5))
    expect(api.create.mock.calls[4][0]).toEqual(request)
    await waitFor(() => expect(screen.queryByText(/Offline/)).toBeNull())
  })

  it.each(["pdf", "audio", "video"])(
    "opens a read-only %s preview and loads usage only on demand",
    async (kind) => {
      const item = { ...pdf, kind, url: `https://cdn.example.com/book.${kind}` }
      api.list.mockResolvedValue({ ...page, media: [item] })
      api.retrieve.mockResolvedValue({
        media: item,
        usage: [{ id: "p1", resource: "product", label: "Travel bag" }],
      })
      const user = show(<MediaPage />)
      const preview = await screen.findByRole("button", {
        name: "Preview book.pdf",
      })
      expect(api.retrieve).not.toHaveBeenCalled()
      await user.click(preview)
      await screen.findByText("Travel bag")
      expect(api.retrieve).toHaveBeenCalledWith(item.id)
      expect(
        screen
          .getByRole("dialog")
          .querySelector(kind === "pdf" ? "object" : kind)
      ).toBeTruthy()
      expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
      await user.keyboard("{Escape}")
      await waitFor(() => expect(document.activeElement).toBe(preview))
    }
  )

  it("edits metadata without nested forms, validates tags and returns the revised image", async () => {
    permissions.canUpdate = true
    const select = vi.fn()
    const updated = { ...image, alt: "Sunset", tags: ["forest", "lake"] }
    api.retrieve.mockResolvedValue({ media: image, usage: [] })
    api.update.mockResolvedValue({ media: updated })
    const user = show(
      <form>
        <MediaPicker onSelect={select} />
      </form>
    )
    await user.click(screen.getByRole("button"))
    await user.click(
      await screen.findByRole("button", { name: image.filename })
    )
    await user.click(screen.getByRole("button", { name: "Preview photo.jpg" }))
    await user.type(await screen.findByLabelText("Alternative text"), "Sunset")
    expect(document.querySelectorAll("form")).toHaveLength(1)
    const tags = screen.getByLabelText(/Tags/)
    fireEvent.change(tags, { target: { value: "x".repeat(51) } })
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled
    ).toBe(true)
    fireEvent.change(tags, { target: { value: "forest، lake" } })
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith(
        image.id,
        expect.objectContaining({ alt: "Sunset", tags: updated.tags })
      )
    )
    await user.click(await screen.findByRole("button", { name: "Select" }))
    expect(select).toHaveBeenCalledWith([updated])
  })

  it("reports partial trash results by file and keeps restore behind update permission", async () => {
    permissions.canDelete = true
    api.batch.mockResolvedValue({
      results: [
        { id: other.id, status: "ok" },
        { id: image.id, status: "in_use" },
      ],
    })
    const user = show(<MediaPage />)
    await user.click(await screen.findByRole("button", { name: "Select page" }))
    expect(screen.queryByRole("button", { name: "Move" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Move to trash" }))
    expect(
      (await screen.findByText(/In use/)).closest("li")?.textContent
    ).toContain(image.filename)
    expect(screen.getByText("Completed").closest("li")?.textContent).toContain(
      other.filename
    )
    expect(api.batch).toHaveBeenCalledWith({
      ids: [image.id, other.id],
      action: "trash",
    })
    await user.click(screen.getByRole("button", { name: "Trash" }))
    await waitFor(() =>
      expect(api.list).toHaveBeenCalledWith(
        expect.objectContaining({ trash: true })
      )
    )
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Select page" })).toBeNull()
  })

  it("creates a folder, moves a selection and restores trashed items without delete permission", async () => {
    permissions.canUpdate = permissions.canCreate = true
    api.createFolder.mockResolvedValue({ folder: page.folders[0] })
    api.batch.mockResolvedValue({ results: [{ id: image.id, status: "ok" }] })
    const user = show(<MediaPage />)
    await user.click(screen.getByRole("button", { name: "New folder" }))
    await user.type(screen.getByLabelText("New folder"), " Catalog ")
    await user.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() =>
      expect(api.createFolder).toHaveBeenCalledWith({ name: "Catalog" })
    )
    await user.click(
      await screen.findByRole("button", { name: image.filename })
    )
    expect(screen.queryByRole("button", { name: "Move to trash" })).toBeNull()
    await user.selectOptions(screen.getByLabelText("Destination folder"), "f1")
    await user.click(screen.getByRole("button", { name: "Move" }))
    await waitFor(() =>
      expect(api.batch).toHaveBeenCalledWith({
        ids: [image.id],
        action: "move",
        folder_id: "f1",
      })
    )
    api.list.mockResolvedValue({
      ...page,
      media: [{ ...image, trashed_at: "2026-03-01" }],
    })
    await user.click(screen.getByRole("button", { name: "Trash" }))
    expect(document.querySelector('input[type="file"]')).toBeNull()
    await user.click(
      await screen.findByRole("button", { name: image.filename })
    )
    await user.click(screen.getByRole("button", { name: "Restore" }))
    await waitFor(() =>
      expect(api.batch).toHaveBeenCalledWith({
        ids: [image.id],
        action: "restore",
      })
    )
  })
})
