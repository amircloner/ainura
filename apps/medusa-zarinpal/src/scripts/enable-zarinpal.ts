import { ExecArgs } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import { updateRegionsWorkflow } from '@medusajs/medusa/core-flows'

// Idempotent: adds the Zarinpal gateway next to manual payment on every Iranian region.
export default async function enableZarinpal({ container }: ExecArgs) {
  const regions = await container
    .resolve(Modules.REGION)
    .listRegions({ currency_code: { $in: ['irt', 'irr'] } })
  await updateRegionsWorkflow(container).run({
    input: {
      selector: { id: regions.map((region) => region.id) },
      update: { payment_providers: ['pp_system_default', 'pp_zarinpal_zarinpal'] },
    },
  })
  container
    .resolve(ContainerRegistrationKeys.LOGGER)
    .info(`Zarinpal enabled on ${regions.length} region(s)`)
}
