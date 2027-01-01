import { MedusaService } from "@medusajs/framework/utils"
import {
  DigipaySetting,
  InstallmentAttempt,
  InstallmentOperation,
} from "./models/installment"

export default class InstallmentsService extends MedusaService({
  InstallmentAttempt,
  InstallmentOperation,
  DigipaySetting,
}) {}

export type Attempt = Awaited<
  ReturnType<InstallmentsService["retrieveInstallmentAttempt"]>
>
export type Operation = Awaited<
  ReturnType<InstallmentsService["retrieveInstallmentOperation"]>
>
export type DigipaySettingRecord = Awaited<
  ReturnType<InstallmentsService["retrieveDigipaySetting"]>
>
