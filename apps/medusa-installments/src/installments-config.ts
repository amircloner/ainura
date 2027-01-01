import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { installmentConfig } from "./installments/config"
import { INSTALLMENTS_MODULE } from "./modules/installments"

export const installmentModule = { resolve: "./src/modules/installments" }

export const installmentLockingModule = {
  resolve: "@medusajs/medusa/locking",
  options: {
    providers: [
      {
        resolve: "@medusajs/medusa/locking-postgres",
        id: "locking-postgres",
        is_default: true,
      },
    ],
  },
}

export function withInstallmentProviders<
  T extends {
    dependencies?: string[]
    options: { providers: { id: string; resolve: string; options?: unknown }[] }
  },
>(payment: T) {
  // Always register DigiPay so Admin Settings can enable it at runtime without restarting.
  const providers = (["snapppay", "digipay"] as const).flatMap((gateway) =>
    gateway === "digipay" || installmentConfig(gateway)
      ? [
          {
            id: gateway,
            resolve: `./src/modules/${gateway}`,
          },
        ]
      : []
  )
  return {
    ...payment,
    dependencies: [
      ...new Set([
        ...(payment.dependencies ?? []),
        INSTALLMENTS_MODULE,
        Modules.LOCKING,
        ContainerRegistrationKeys.QUERY,
      ]),
    ],
    options: {
      ...payment.options,
      providers: [...payment.options.providers, ...providers],
    },
  }
}
