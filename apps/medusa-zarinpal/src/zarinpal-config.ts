import { ContainerRegistrationKeys } from '@medusajs/framework/utils'

const MERCHANT_ID = /^[0-9A-Za-z-]{36}$/

export function zarinpalPaymentModule() {
  const merchantId = process.env.ZARINPAL_MERCHANT_ID
  const callbackUrl = process.env.ZARINPAL_CALLBACK_URL
  const sandbox = process.env.ZARINPAL_SANDBOX === 'true'
  if (!merchantId || !MERCHANT_ID.test(merchantId)) throw new Error('Set ZARINPAL_MERCHANT_ID (merchant UUID)')
  const callback = URL.parse(callbackUrl ?? '')
  const local = sandbox && callback?.protocol === 'http:' && callback.hostname === 'localhost'
  if (!callback || (callback.protocol !== 'https:' && !local)) {
    throw new Error('Set ZARINPAL_CALLBACK_URL to an https URL (http://localhost only with ZARINPAL_SANDBOX=true)')
  }
  return {
    resolve: '@medusajs/medusa/payment' as const,
    dependencies: [ContainerRegistrationKeys.LOGGER],
    options: { providers: [
      { id: 'zarinpal', resolve: './src/modules/zarinpal', options: { merchantId, sandbox, callbackUrl } },
    ] },
  }
}
