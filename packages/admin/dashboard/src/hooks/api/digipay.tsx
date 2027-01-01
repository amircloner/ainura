import { FetchError } from "@medusajs/js-sdk"
import {
  QueryKey,
  UseMutationOptions,
  UseQueryOptions,
  useMutation,
  useQuery,
} from "@tanstack/react-query"
import { sdk } from "../../lib/client"
import { queryClient } from "../../lib/query-client"
import { queryKeysFactory } from "../../lib/query-key-factory"

export const digipayQueryKeys = queryKeysFactory("digipay")

export type AdminDigipaySettings = {
  enabled: boolean
  api_url: string
  callback_url: string | null
  redirect_origins: string[]
  digipay_version: string
  max_payable_seconds: number
  allowed_purchase_types: number[]
  default_product_type: number
  auto_delivery_on_fulfillment: boolean
  refund_enabled: boolean
  merchant_ready: boolean
  panel_refunds_approved: boolean
  storefront_origin: string | null
  client_id: string | null
  client_id_masked: string | null
  username: string | null
  username_masked: string | null
  has_client_secret: boolean
  has_password: boolean
  credential_source: "database" | "env" | "none"
  receipt_secret_configured: boolean
  last_tested_at: string | null
  last_test_status: string | null
  last_test_message: string | null
}

export type AdminDigipaySettingsResponse = {
  settings: AdminDigipaySettings
}

export type AdminUpdateDigipaySettingsPayload = {
  enabled?: boolean
  api_url?: string
  callback_url?: string | null
  redirect_origins?: string[]
  digipay_version?: string
  max_payable_seconds?: number
  allowed_purchase_types?: number[]
  default_product_type?: number
  auto_delivery_on_fulfillment?: boolean
  refund_enabled?: boolean
  merchant_ready?: boolean
  panel_refunds_approved?: boolean
  storefront_origin?: string | null
  client_id?: string | null
  client_secret?: string | null
  clear_client_secret?: boolean
  username?: string | null
  password?: string | null
  clear_password?: boolean
}

export type AdminDigipayConnectionTestResponse = {
  result: {
    ok: boolean
    expires_in: number | null
    scope: string | null
    message: string
  }
}

export type AdminDigipayRefundAdditionalInfo = {
  prepaymentAmount?: number | null
  cashAmount?: number | null
  creditAmount?: number | null
  creditCashAmount?: number | null
  needProviderSettlement?: boolean | null
}

export type AdminDigipayRefundInquiryData = {
  providerId: string
  trackingCode: string
  status: 0 | 1 | 2
  resultCode?: number | null
  transferDate?: number | null
  destinationType?: number | null
  destination?: string | null
  bankRefNumbers?: string[] | null
  additionalInfo?: AdminDigipayRefundAdditionalInfo | null
  resultMessage?: string
}

export type AdminDigipayRefundInquiryOutcome =
  | { outcome: "succeeded"; data: AdminDigipayRefundInquiryData }
  | { outcome: "pending"; data: AdminDigipayRefundInquiryData }
  | {
      outcome: "failed"
      documented: boolean
      resultCode?: number | null
      errorDescription?: string
      data: AdminDigipayRefundInquiryData
    }
  | { outcome: "not_found"; code: 1121; message?: string }
  | { outcome: "retry_inquiry"; code?: number; message?: string }

export type AdminDigipayOperation = {
  id: string
  key: string
  attempt_id: string
  kind: "cancel" | "reduce" | "deliver" | "refund"
  state: "pending" | "submitted" | "review" | "gateway_applied" | "completed"
  payload: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export type AdminDigipayTransaction = {
  id: string
  order_id: string | null
  confirmation: string | null
  cart_id: string
  merchant_reference: string
  provider_reference: string | null
  tracking_code: string | null
  purchase_type: number
  payment_gateway: number | null
  rrn: string | null
  credit_provider: string | null
  repayment_option: number | null
  verify_details: Record<string, unknown> | null
  state: string
  currency_code: string
  amount_rials: number
  refunded_rials: number
  refundable_rials: number
  delivery_required: boolean
  created_at?: string
  callback_at?: string | null
  deliveries: AdminDigipayOperation[]
  refunds: AdminDigipayOperation[]
}

export type AdminDigipayTransactionsResponse = {
  transactions: AdminDigipayTransaction[]
  count: number
  limit: number
  offset: number
}

export type AdminCreateDigipayRefundPayload = {
  attempt_id?: string
  order_id?: string
  amount_rials?: number
  refund_type?: 0 | 5 | 11 | 13
  customer_name?: string
  description?: string
  sale_order_id?: string
  idempotency_key?: string
}

export const useDigipaySettings = (
  options?: Omit<
    UseQueryOptions<
      AdminDigipaySettingsResponse,
      FetchError,
      AdminDigipaySettingsResponse,
      QueryKey
    >,
    "queryFn" | "queryKey"
  >
) => {
  const { data, ...rest } = useQuery({
    queryKey: digipayQueryKeys.detail("settings"),
    queryFn: async () =>
      sdk.client.fetch<AdminDigipaySettingsResponse>("/admin/digipay/settings"),
    ...options,
  })
  return { settings: data?.settings, ...rest }
}

export const useUpdateDigipaySettings = (
  options?: UseMutationOptions<
    AdminDigipaySettingsResponse,
    FetchError,
    AdminUpdateDigipaySettingsPayload
  >
) => {
  return useMutation({
    ...options,
    mutationFn: async (payload) =>
      sdk.client.fetch<AdminDigipaySettingsResponse>(
        "/admin/digipay/settings",
        {
          method: "POST",
          body: payload,
        }
      ),
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: digipayQueryKeys.all })
      options?.onSuccess?.(data, variables, onMutateResult, context)
    },
  })
}

export const useTestDigipayConnection = (
  options?: UseMutationOptions<
    AdminDigipayConnectionTestResponse,
    FetchError,
    void
  >
) => {
  return useMutation({
    ...options,
    mutationFn: async () =>
      sdk.client.fetch<AdminDigipayConnectionTestResponse>(
        "/admin/digipay/test-connection",
        { method: "POST" }
      ),
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({
        queryKey: digipayQueryKeys.detail("settings"),
      })
      options?.onSuccess?.(data, variables, onMutateResult, context)
    },
  })
}

export const useDigipayTransactions = (
  query?: { state?: string; q?: string; limit?: number; offset?: number },
  options?: Omit<
    UseQueryOptions<
      AdminDigipayTransactionsResponse,
      FetchError,
      AdminDigipayTransactionsResponse,
      QueryKey
    >,
    "queryFn" | "queryKey"
  >
) => {
  const { data, ...rest } = useQuery({
    queryKey: digipayQueryKeys.list(query),
    queryFn: async () =>
      sdk.client.fetch<AdminDigipayTransactionsResponse>(
        "/admin/digipay/transactions",
        { query }
      ),
    ...options,
  })
  return {
    transactions: data?.transactions ?? [],
    count: data?.count ?? 0,
    ...rest,
  }
}

export const useDeliverDigipayAttempt = (
  options?: UseMutationOptions<
    { operation: AdminDigipayOperation },
    FetchError,
    {
      attemptId: string
      invoice_number?: string
      products?: string[]
    }
  >
) => {
  return useMutation({
    ...options,
    mutationFn: async ({ attemptId, ...body }) =>
      sdk.client.fetch<{ operation: AdminDigipayOperation }>(
        `/admin/digipay/attempts/${encodeURIComponent(attemptId)}/deliver`,
        {
          method: "POST",
          body,
        }
      ),
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: digipayQueryKeys.lists() })
      options?.onSuccess?.(data, variables, onMutateResult, context)
    },
  })
}

export const useCreateDigipayRefund = (
  options?: UseMutationOptions<
    {
      operation: AdminDigipayOperation
      inquiry: AdminDigipayRefundInquiryOutcome | null
    },
    FetchError,
    AdminCreateDigipayRefundPayload
  >
) => {
  return useMutation({
    ...options,
    mutationFn: async (payload) =>
      sdk.client.fetch<{
        operation: AdminDigipayOperation
        inquiry: AdminDigipayRefundInquiryOutcome | null
      }>("/admin/digipay/refunds", {
        method: "POST",
        body: payload,
      }),
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: digipayQueryKeys.lists() })
      options?.onSuccess?.(data, variables, onMutateResult, context)
    },
  })
}

export const useInquireDigipayRefund = (
  options?: UseMutationOptions<
    {
      operation: AdminDigipayOperation
      inquiry: AdminDigipayRefundInquiryOutcome
    },
    FetchError,
    string
  >
) => {
  return useMutation({
    ...options,
    mutationFn: async (operationId) =>
      sdk.client.fetch<{
        operation: AdminDigipayOperation
        inquiry: AdminDigipayRefundInquiryOutcome
      }>(`/admin/digipay/refunds/${encodeURIComponent(operationId)}/inquiry`, {
        method: "POST",
      }),
    onSuccess: (data, variables, onMutateResult, context) => {
      queryClient.invalidateQueries({ queryKey: digipayQueryKeys.lists() })
      options?.onSuccess?.(data, variables, onMutateResult, context)
    },
  })
}

export const useDirectDigipayRefundInquiry = (
  options?: UseMutationOptions<
    { inquiry: AdminDigipayRefundInquiryOutcome },
    FetchError,
    { inquiry_id: string; refund_type: 0 | 5 | 11 | 13 }
  >
) => {
  return useMutation({
    mutationFn: async (payload) =>
      sdk.client.fetch<{ inquiry: AdminDigipayRefundInquiryOutcome }>(
        "/admin/digipay/refund-inquiry",
        {
          method: "POST",
          body: payload,
        }
      ),
    ...options,
  })
}
