import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { completeInstallment } from "../installments/checkout"
import { inquireDigipayRefundOperation } from "../installments/digipay-operations"
import { retryDigipayDelivery } from "../installments/operations"
import { attemptLock, expireAttempt } from "../installments/provider"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentsService from "../modules/installments/service"

export default async function recoverInstallments(container: MedusaContainer) {
  const db = container.resolve<InstallmentsService>(INSTALLMENTS_MODULE)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const attempts = await db.listInstallmentAttempts(
    { state: ["ready", "verifying", "verified"] },
    { take: 6, order: { updated_at: "ASC" } }
  )
  const deliveries = await db.listInstallmentOperations(
    { kind: "deliver", state: ["pending", "submitted"] },
    { take: 6, order: { updated_at: "ASC" } }
  )
  const refunds = await db.listInstallmentOperations(
    { kind: "refund", state: ["submitted"] },
    { take: 6, order: { updated_at: "ASC" } }
  )
  const expired = await db.listInstallmentAttempts(
    {
      state: ["starting", "pending"],
      expires_at: { $lt: new Date(Date.now() - 180_000) },
    },
    { take: 6, order: { updated_at: "ASC" } }
  )
  for (const attempt of attempts) {
    await completeInstallment(container, attempt.id).catch(() =>
      logger.warn(`Installment recovery interrupted: ${attempt.receipt_id}`)
    )
  }
  for (const operation of deliveries) {
    await retryDigipayDelivery(container, operation.id).catch(() =>
      logger.warn(`Installment delivery retry interrupted: ${operation.id}`)
    )
  }
  for (const operation of refunds) {
    await inquireDigipayRefundOperation(container, operation.id).catch(() =>
      logger.warn(`DigiPay refund inquiry polling interrupted: ${operation.id}`)
    )
  }
  for (const attempt of expired) {
    await container
      .resolve(Modules.LOCKING)
      .execute(
        attemptLock(attempt.cart_id),
        async () => {
          const current = await db.retrieveInstallmentAttempt(attempt.id)
          if (!(await expireAttempt(db, current)) && current.state === "pending") {
            await db.updateInstallmentAttempts({
              id: current.id,
              state: "review",
            })
            logger.warn(
              `Expired installment requires reconciliation: ${current.receipt_id}`
            )
          }
        },
        { timeout: 2 }
      )
      .catch(() =>
        logger.warn(`Installment expiry check interrupted: ${attempt.receipt_id}`)
      )
  }
}

export const config = { name: "recover-installments", schedule: "* * * * *" }
