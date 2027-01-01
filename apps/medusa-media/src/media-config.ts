import { z } from "@medusajs/framework/zod"
import { loadEnv } from "@medusajs/framework/utils"

const endpoint = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value)
    return (
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        ((process.env.NODE_ENV === "test" ||
          process.env.NODE_ENV === "development") &&
          url.protocol === "http:" &&
          url.hostname === "127.0.0.1"))
    )
  })

export function mediaLibraryModule() {
  if (
    process.env.NODE_ENV === "development" &&
    !Object.keys(process.env).some((key) => key.startsWith("SILO_"))
  ) {
    loadEnv("development", ".local/media")
  }
  if (
    process.env.NODE_ENV !== "test" &&
    process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0"
  ) {
    throw new Error(
      "Silo requires TLS certificate verification. Unset NODE_TLS_REJECT_UNAUTHORIZED=0."
    )
  }
  const env = z
    .object({
      SILO_ENDPOINT: endpoint,
      SILO_FILE_URL: endpoint,
      SILO_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/),
      SILO_REGION: z.string().min(1),
      SILO_ACCESS_KEY_ID: z.string().min(1),
      SILO_SECRET_ACCESS_KEY: z.string().min(1),
      SILO_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false"),
      SILO_USE_ACL: z.enum(["true", "false"]).default("false"),
    })
    .parse(process.env)

  return {
    resolve: "./src/modules/media-library",
    options: {
      providers: [
        {
          resolve: "@medusajs/medusa/file-s3",
          id: "silo",
          options: {
            endpoint: env.SILO_ENDPOINT,
            file_url: env.SILO_FILE_URL.replace(/\/+$/, ""),
            prefix: "media/",
            region: env.SILO_REGION,
            bucket: env.SILO_BUCKET,
            access_key_id: env.SILO_ACCESS_KEY_ID,
            secret_access_key: env.SILO_SECRET_ACCESS_KEY,
            acl: env.SILO_USE_ACL === "true" ? "public-read" : false,
            additional_client_config: {
              forcePathStyle: env.SILO_FORCE_PATH_STYLE === "true",
            },
          },
        },
      ],
    },
  }
}
