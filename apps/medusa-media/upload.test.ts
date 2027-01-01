import assert from "node:assert/strict"
import { mkdtemp, rm, truncate, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { inspectMedia, verifyPublicMedia } from "./src/media-upload"
import { mediaLibraryModule } from "./src/media-config"

test("local development uses only the loopback MinIO endpoint, never production", () => {
  const saved = process.env
  process.env = {
    NODE_ENV: "development",
    SILO_ENDPOINT: "http://127.0.0.1:9010",
    SILO_FILE_URL: "http://127.0.0.1:9010/ainura-media",
    SILO_ACCESS_KEY_ID: "test",
    SILO_SECRET_ACCESS_KEY: "test",
    SILO_REGION: "us-east-1",
    SILO_BUCKET: "ainura-media",
  }
  try {
    assert.equal(
      mediaLibraryModule().options.providers[0].options.bucket,
      "ainura-media"
    )
    process.env.NODE_ENV = "production"
    assert.throws(mediaLibraryModule)
    process.env.NODE_ENV = "development"
    process.env.SILO_ENDPOINT = "http://storage.example.org"
    assert.throws(mediaLibraryModule)
  } finally {
    process.env = saved
  }
})

test("refuse storage credentials with TLS verification disabled", () => {
  const saved = process.env
  process.env = {
    ...saved,
    NODE_ENV: "production",
    NODE_TLS_REJECT_UNAUTHORIZED: "0",
  }
  try {
    assert.throws(mediaLibraryModule, /TLS/)
  } finally {
    process.env = saved
  }
})

test("only supported public media with matching bytes, name and type", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "media-check-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, "upload")
  for (const data of ["", "<svg onload='alert(1)'/>", "<html></html>"]) {
    await writeFile(path, data)
    await assert.rejects(inspectMedia(path, "a.png", "image/png"), /Invalid/)
  }
  await writeFile(
    path,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    )
  )
  const image = await inspectMedia(path, "عکس.PNG", "image/png")
  assert.equal(image.kind, "image")
  assert.equal(image.size, 68)
  assert.equal(image.sha256.length, 64)
  await assert.rejects(inspectMedia(path, "a.png", "image/jpeg"), /Invalid/)
  await assert.rejects(inspectMedia(path, "a.svg"), /Invalid/)
  await assert.rejects(inspectMedia(path, "../a.png"), /Invalid/)
  await truncate(path, 12 * 1024 ** 2 + 1)
  await assert.rejects(inspectMedia(path, "a.png"), /Invalid/)
})

test("verification never requests untrusted URLs or another bucket path", async (t) => {
  const old = process.env.SILO_FILE_URL
  process.env.SILO_FILE_URL = "https://cdn.example.org/public"
  t.after(() => {
    if (old) process.env.SILO_FILE_URL = old
    else delete process.env.SILO_FILE_URL
  })
  const request = t.mock.method(globalThis, "fetch", () => new Response("fake"))
  for (const url of [
    "https://evil.example.org/a",
    "https://cdn.example.org/public/media/../private/a",
  ]) {
    await assert.rejects(verifyPublicMedia(url, 4, "bad"))
  }
  assert.equal(request.mock.callCount(), 0)
  await assert.rejects(
    verifyPublicMedia("https://cdn.example.org/public/media/a.png", 4, "bad")
  )
  assert.equal(request.mock.callCount(), 1)
})
