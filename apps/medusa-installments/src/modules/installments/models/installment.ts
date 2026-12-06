import { model } from "@medusajs/framework/utils"

export const InstallmentAttempt = model.define("installment_attempt", {
  id: model.id({ prefix: "insatt" }).primaryKey(),
  gateway: model.enum(["snapppay", "digipay"]),
  cart_id: model.text().index(),
  active_cart_id: model.text().nullable(),
  payment_collection_id: model.text(),
  payment_session_id: model.text().unique(),
  merchant_reference: model.text(),
  provider_reference: model.text().nullable(),
  payment_url: model.text().nullable(),
  tracking_code: model.text().nullable(),
  receipt_id: model.text().unique(),
  receipt_hash: model.text(),
  request_key: model.text(),
  state: model.enum(["starting", "pending", "ready", "verifying", "verified", "placed", "failed", "review"]).index(),
  currency_code: model.text(),
  amount: model.bigNumber(),
  basket: model.json(),
  fingerprint: model.text(),
  expires_at: model.dateTime(),
  callback_at: model.dateTime().nullable(),
  recovery_count: model.number().default(0),
  order_id: model.text().nullable(),
  confirmation: model.text().nullable(),
}).indexes([
  { on: ["gateway", "merchant_reference"], unique: true },
  { on: ["cart_id", "request_key"], unique: true },
  { on: ["active_cart_id"], unique: true },
  { on: ["order_id"], unique: true },
])

export const InstallmentOperation = model.define("installment_operation", {
  id: model.id({ prefix: "insop" }).primaryKey(),
  key: model.text().unique(),
  attempt_id: model.text().index(),
  active_attempt_id: model.text().nullable(),
  kind: model.enum(["cancel", "reduce", "deliver"]),
  state: model.enum(["pending", "submitted", "review", "gateway_applied", "completed"]).index(),
  payload: model.json(),
}).indexes([{ on: ["active_attempt_id"], unique: true }])
