import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import { InstallmentProvider } from "../../installments/provider"

class SnappPayProvider extends InstallmentProvider {
  static identifier = "snapppay"
  protected gateway = "snapppay" as const
}

export default ModuleProvider(Modules.PAYMENT, { services: [SnappPayProvider] })
