import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import {
  CreateBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import {
  ContainerRegistrationKeys,
  generateJwtToken,
  Modules,
} from "@medusajs/framework/utils"
import load from "@medusajs/medusa/loaders/index"
import express from "express"
import { migrateMedia } from "./src/media-migration"

test("disposable Medusa / PostgreSQL / MinIO media lifecycle", async (t) => {
  assert.equal(process.env.MEDIA_DISPOSABLE_TEST, "1")
  assert.equal(process.env.NODE_ENV, "test")
  process.env.ENABLE_RBAC_MODULE = "true"
  const { app, container, shutdown } = await load({
    directory: __dirname,
    expressApp: express(),
  })
  const server = app.listen(0, "127.0.0.1")
  t.after(async () => {
    server.close()
    await shutdown()
  })
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const url = `http://127.0.0.1:${address.port}/admin/media`
  const s3 = new S3Client({
    endpoint: "http://127.0.0.1:55470",
    forcePathStyle: true,
    region: "us-east-1",
    credentials: {
      accessKeyId: "media-test",
      secretAccessKey: "media-test-only",
    },
  })
  t.after(() => s3.destroy())
  const Bucket = "media-test"
  await s3.send(new CreateBucketCommand({ Bucket })).catch((e) => {
    if (e.name !== "BucketAlreadyOwnedByYou") throw e
  })
  await s3.send(
    new PutBucketPolicyCommand({
      Bucket,
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: "*",
            Action: "s3:GetObject",
            Resource: `arn:aws:s3:::${Bucket}/media/*`,
          },
        ],
      }),
    })
  )

  const rbac = container.resolve(Modules.RBAC)
  const outsider = await rbac.createRbacRoles({ name: randomUUID() })
  const headers = async (role_id: string) => {
    const user = await container
      .resolve(Modules.USER)
      .createUsers({ email: `${randomUUID()}@example.org` })
    await rbac.createRbacRoleAssignments([
      { role_id, reference: "user", reference_id: user.id },
    ])
    const token = generateJwtToken(
      {
        actor_id: user.id,
        actor_type: "user",
        auth_identity_id: randomUUID(),
        app_metadata: { user: user.id, roles: [role_id] },
      },
      { secret: "media-test-only", expiresIn: "5m" }
    )
    return { authorization: `Bearer ${token}` }
  }
  const admin = await headers("role_super_admin")
  const restricted = await headers(outsider.id)
  const readerRole = await rbac.createRbacRoles({ name: randomUUID() })
  const [policy] = await rbac.listRbacPolicies({ key: ["file:read"] })
  await rbac.createRbacRolePolicies([
    { role_id: readerRole.id, policy_id: policy.id },
  ])
  const reader = await headers(readerRole.id)
  const modules = await fetch(new URL("/admin/modules", url), {
    headers: reader,
  })
  assert(
    (await modules.json()).modules.some(
      ({ key }: { key: string }) => key === "mediaLibrary"
    )
  )
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await fetch(url, { headers: restricted })).status, 403)
  const request = async (
    path: string,
    body?: FormData | object,
    status = 200,
    actor = admin
  ) => {
    const res = await fetch(
      url + path,
      body instanceof FormData
        ? { method: "POST", headers: actor, body }
        : body
          ? {
              method: "POST",
              headers: { ...actor, "content-type": "application/json" },
              body: JSON.stringify(body),
            }
          : { headers: actor }
    )
    const text = await res.text()
    assert.equal(res.status, status, text.slice(0, 500))
    return JSON.parse(text)
  }
  const form = new FormData()
  form.set("upload_id", randomUUID())
  await request("", form, 403, reader)
  const privateKey = `exports/${randomUUID()}.csv`
  await s3.send(
    new PutObjectCommand({ Bucket, Key: privateKey, Body: "private" })
  )
  assert.equal((await request(`?q=${privateKey.split("/")[1]}`)).count, 0)
  assert.equal(
    (await fetch(`http://127.0.0.1:55470/${Bucket}/${privateKey}`)).status,
    403
  )
  form.set("file", new Blob(["<svg></svg>"], { type: "image/png" }), "a.png")
  await request("", form, 400)
  form.set(
    "file",
    new Blob(
      [
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64"
        ),
      ],
      { type: "image/png" }
    ),
    "عکس.png"
  )
  const { media } = await request("", form)
  assert.equal(media.filename, "عکس.png")
  assert.equal(media.object_key, undefined)
  assert.equal((await request("", form)).media.id, media.id)
  assert.equal((await fetch(media.url)).status, 200)
  const { folder } = await request("/folders", { name: randomUUID() })
  const id = media.id
  await request(`/${id}`, { url: "https://example.org/1.png" }, 400)
  await request(`/${id}`, { alt: "hat" }, 403, reader)
  await request("/folders", { name: "Folder" }, 403, reader)
  await request("/batch", { ids: [id], action: "trash" }, 403, reader)
  await request(
    "/batch",
    { ids: [id], action: "move", folder_id: null },
    403,
    reader
  )
  await request(`/${id}`, { folder_id: folder.id, alt: "hat", tags: ["hat"] })
  assert.equal(
    (await request(`?folder_id=${folder.id}&tag=hat&mime_type[0]=image%2Fpng`))
      .count,
    1
  )
  assert.equal((await request(`/${id}`)).media.alt, "hat")
  const batch = async (action: string) =>
    (await request("/batch", { ids: [id], action })).results[0].status
  const product = await container.resolve(Modules.PRODUCT).createProducts({
    title: "Hat",
    handle: randomUUID(),
    thumbnail: media.url,
  })
  assert.equal((await request(`/${id}`)).usage[0].id, product.id)
  assert.deepEqual((await request(`/${id}`, undefined, 200, reader)).usage, [])
  assert.equal(await batch("trash"), "in_use")
  await container
    .resolve(Modules.PRODUCT)
    .updateProducts(product.id, { thumbnail: null })
  assert.equal(await batch("trash"), "ok")
  assert.equal((await request(`?folder_id=${folder.id}`)).count, 0)
  assert.equal((await request(`?folder_id=${folder.id}&trash=true`)).count, 1)
  assert.equal(await batch("restore"), "ok")
  assert.equal((await request(`/${id}`)).media.url, media.url)

  // Verification was interrupted after object storage committed. Reuse that object.
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  await db("media_asset").where({ id }).update({ status: "pending" })
  assert.equal((await request(`?folder_id=${folder.id}`)).count, 0)
  await request("", form, 409)
  await db("media_asset")
    .where({ id })
    .update({ updated_at: new Date(Date.now() - 3600000) })
  assert.equal((await request("", form)).media.url, media.url)
  const original = form.get("file") as File
  form.set(
    "file",
    new Blob([original, "other"], { type: original.type }),
    original.name
  )
  await request("", form, 409)
  const directory = await mkdtemp(join(tmpdir(), "media-migration-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const root = join(directory, "public")
  await mkdir(root)
  await writeFile(
    join(root, "hat.png"),
    new Uint8Array(await original.arrayBuffer())
  )
  const prefix = `/images/${randomUUID()}/`
  const thumbnail = `${prefix}hat.png`
  const products = container.resolve(Modules.PRODUCT)
  await products.updateProducts(product.id, { thumbnail })
  const args = [
    `root=${prefix}=${root}`,
    `manifest=${join(directory, "run.json")}`,
  ]
  const run = (...extra: string[]) =>
    migrateMedia({ container, args: [...args, ...extra] })
  assert.equal((await run()).files, 1)
  const confirm = ["confirm-backup", `confirm-destination=${Bucket}`]
  assert.equal((await run("apply", "confirm-probe", ...confirm)).changed, 1)
  const migrated = await products.retrieveProduct(product.id)
  assert.ok(
    migrated.thumbnail?.startsWith(`${process.env.SILO_FILE_URL}/media/`)
  )
  assert.equal((await run("apply", "confirm-probe", ...confirm)).changed, 0)
  assert.equal((await run("rollback", ...confirm)).changed, 1)
  assert.equal(
    (await products.retrieveProduct(product.id)).thumbnail,
    thumbnail
  )
})
