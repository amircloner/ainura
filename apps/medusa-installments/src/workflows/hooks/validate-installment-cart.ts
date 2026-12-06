import { completeCartWorkflow } from "@medusajs/medusa/core-flows"
import { validateInstallmentCart } from "../../installments/checkout"

completeCartWorkflow.hooks.validate(async ({ cart, input }, { container, context }) => {
  await validateInstallmentCart(container, input.id, cart?.payment_collection?.payment_sessions ?? [], context.requestId)
})
