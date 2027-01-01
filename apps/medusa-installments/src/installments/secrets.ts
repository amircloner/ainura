import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto"

const PREFIX = "enc:v1:"
const IV_BYTES = 12
const TAG_BYTES = 16

function deriveKey(): Buffer {
  const material =
    process.env.DIGIPAY_SETTINGS_ENCRYPTION_KEY?.trim() ||
    process.env.INSTALLMENTS_RECEIPT_SECRET?.trim() ||
    process.env.COOKIE_SECRET?.trim() ||
    ""
  if (!material) {
    throw new Error(
      "Set DIGIPAY_SETTINGS_ENCRYPTION_KEY (or INSTALLMENTS_RECEIPT_SECRET / COOKIE_SECRET) to encrypt stored gateway secrets"
    )
  }
  return createHash("sha256")
    .update("ainura:digipay:settings:v1:")
    .update(material)
    .digest()
}

export function encryptSecret(plaintext: string): string {
  const key = deriveKey()
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${Buffer.concat([iv, tag, ciphertext]).toString("base64url")}`
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) {
    return null
  }
  if (!stored.startsWith(PREFIX)) {
    throw new Error("Invalid encrypted secret format")
  }
  const raw = Buffer.from(stored.slice(PREFIX.length), "base64url")
  if (raw.length < IV_BYTES + TAG_BYTES + 1) {
    throw new Error("Corrupted encrypted secret payload")
  }
  const iv = raw.subarray(0, IV_BYTES)
  const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES)
  const ciphertext = raw.subarray(IV_BYTES + TAG_BYTES)
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8")
}

export function maskIdentifier(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }
  const trimmed = value.trim()
  if (trimmed.length <= 4) {
    return "****"
  }
  return `${trimmed.slice(0, 2)}${"*".repeat(Math.min(8, trimmed.length - 4))}${trimmed.slice(-2)}`
}
