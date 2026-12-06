import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import { InstallmentProvider } from "../../installments/provider"

class DigiPayProvider extends InstallmentProvider {
  static identifier = "digipay"
  protected gateway = "digipay" as const
}

export default ModuleProvider(Modules.PAYMENT, { services: [DigiPayProvider] })
