import { TooltipProvider } from "@medusajs/ui"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { RefundInquiryResultCard } from "../digipay-refund-inquiry-section"
import { DigipaySettingsForm } from "../digipay-settings-form"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "fa" },
  }),
}))

describe("DigiPay Admin UI", () => {
  it("renders settings form with write-only secret placeholders and status badges", () => {
    const queryClient = new QueryClient()
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <QueryClientProvider client={queryClient}>
          <DigipaySettingsForm
            canUpdate={true}
            settings={{
              enabled: true,
              api_url: "https://api.mydigipay.com/digipay/api",
              callback_url:
                "https://shop.example.com/payments/installments/digipay/callback",
              redirect_origins: ["https://www.mydigipay.com"],
              digipay_version: "2022-02-02",
              max_payable_seconds: 1800,
              allowed_purchase_types: [13, 5, 11],
              default_product_type: 1,
              auto_delivery_on_fulfillment: true,
              refund_enabled: true,
              merchant_ready: true,
              panel_refunds_approved: false,
              storefront_origin: "https://shop.example.com",
              client_id: "merchant-client",
              client_id_masked: "me********nt",
              username: "merchant-user",
              username_masked: "me********er",
              has_client_secret: true,
              has_password: true,
              credential_source: "database",
              receipt_secret_configured: true,
              last_tested_at: "2027-01-01T10:00:00.000Z",
              last_test_status: "ok",
              last_test_message: "OAuth token issued (TTL 3599s)",
            }}
          />
        </QueryClientProvider>
      </TooltipProvider>
    )

    expect(html).toContain("https://api.mydigipay.com/digipay/api")
    expect(html).toContain("digipay.settings.statusActive")
    expect(html).toContain("OAuth token issued (TTL 3599s)")
    const secretPlaceholderMatches = html.match(
      /placeholder="digipay\.settings\.secretLeaveBlank"/g
    )
    expect(secretPlaceholderMatches).toHaveLength(2)
    expect(html).not.toContain("enc:v1:")
  })

  it("renders Refund Inquiry result card with destination, bankRefNumbers, and Credit/BNPL additionalInfo", () => {
    const html = renderToStaticMarkup(
      <RefundInquiryResultCard
        inquiry={{
          outcome: "succeeded",
          data: {
            providerId: "rfnd_abc",
            trackingCode: "571000000098",
            status: 0,
            resultCode: 0,
            transferDate: 1592502763000,
            destinationType: 3,
            destination: "IR000000000000000000000000",
            bankRefNumbers: ["BNK-77"],
            additionalInfo: {
              prepaymentAmount: 1000,
              cashAmount: 2000,
              creditAmount: 47000,
              creditCashAmount: 0,
              needProviderSettlement: false,
            },
          },
        }}
      />
    )

    expect(html).toContain("571000000098")
    expect(html).toContain("rfnd_abc")
    expect(html).toContain("BNK-77")
    expect(html).toContain("IR000000000000000000000000")
    expect(html).toContain("digipay.inquiry.creditBnplDetails")
  })

  it("renders 1121 not_found and failed refund inquiry outcomes", () => {
    const notFoundHtml = renderToStaticMarkup(
      <RefundInquiryResultCard
        inquiry={{
          outcome: "not_found",
          code: 1121,
          message: "Refund request not found",
        }}
      />
    )
    expect(notFoundHtml).toContain("1121")
    expect(notFoundHtml).toContain("digipay.inquiry.notFoundTitle")

    const failedHtml = renderToStaticMarkup(
      <RefundInquiryResultCard
        inquiry={{
          outcome: "failed",
          documented: true,
          errorDescription: "Refund amount exceeds limit",
          data: {
            providerId: "rfnd_fail",
            trackingCode: "571000000099",
            status: 1,
            resultCode: 6025,
          },
        }}
      />
    )
    expect(failedHtml).toContain("6025")
    expect(failedHtml).toContain("digipay.inquiry.failedDocumentedHint")
  })
})
