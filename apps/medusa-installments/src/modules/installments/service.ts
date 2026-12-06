import { MedusaService } from "@medusajs/framework/utils"
import { InstallmentAttempt, InstallmentOperation } from "./models/installment"

export default class InstallmentsService extends MedusaService({
  InstallmentAttempt,
  InstallmentOperation,
}) {}

export type Attempt = Awaited<ReturnType<InstallmentsService["retrieveInstallmentAttempt"]>>
