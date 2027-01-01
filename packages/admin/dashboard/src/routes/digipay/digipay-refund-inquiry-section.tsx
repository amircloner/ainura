import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  Text,
  toast,
} from "@medusajs/ui"
import { type FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type AdminDigipayRefundInquiryOutcome,
  useDirectDigipayRefundInquiry,
} from "../../hooks/api/digipay"
import {
  destinationTypeLabel,
  DIGIPAY_REFUND_TYPE_OPTIONS,
  formatEpochDate,
  formatRials,
} from "./constants"

export const RefundInquiryResultCard = ({
  inquiry,
}: {
  inquiry: AdminDigipayRefundInquiryOutcome
}) => {
  const { t, i18n } = useTranslation()
  const isFa = i18n.language?.startsWith("fa")

  if (inquiry.outcome === "not_found") {
    return (
      <div className="border-ui-border-base bg-ui-bg-subtle rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <Badge color="orange" size="2xsmall">
            1121
          </Badge>
          <Text size="small" weight="plus">
            {t("digipay.inquiry.notFoundTitle")}
          </Text>
        </div>
        <Text size="small" className="text-ui-fg-subtle mt-1">
          {inquiry.message || t("digipay.inquiry.notFoundHint")}
        </Text>
      </div>
    )
  }

  if (inquiry.outcome === "retry_inquiry") {
    return (
      <div className="border-ui-border-base bg-ui-bg-subtle rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <Badge color="grey" size="2xsmall">
            {inquiry.code ?? "RETRY"}
          </Badge>
          <Text size="small" weight="plus">
            {t("digipay.inquiry.retryTitle")}
          </Text>
        </div>
        <Text size="small" className="text-ui-fg-subtle mt-1">
          {inquiry.message || t("digipay.inquiry.retryHint")}
        </Text>
      </div>
    )
  }

  const { data } = inquiry
  const badgeColor =
    inquiry.outcome === "succeeded"
      ? "green"
      : inquiry.outcome === "pending"
        ? "blue"
        : "red"
  const statusText =
    inquiry.outcome === "succeeded"
      ? t("digipay.inquiry.statusSucceeded")
      : inquiry.outcome === "pending"
        ? t("digipay.inquiry.statusPending")
        : t("digipay.inquiry.statusFailed")

  return (
    <div className="border-ui-border-base bg-ui-bg-base divide-y rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex items-center gap-2">
          <Badge color={badgeColor} size="small">
            {statusText} ({data.status})
          </Badge>
          {data.resultCode != null && (
            <Badge color="grey" size="2xsmall">
              resultCode: {data.resultCode}
            </Badge>
          )}
        </div>
        <Text size="xsmall" className="text-ui-fg-subtle">
          {formatEpochDate(data.transferDate, isFa)}
        </Text>
      </div>

      <div className="grid grid-cols-1 gap-3 px-4 py-3 sm:grid-cols-2">
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("digipay.inquiry.fields.trackingCode")}
          </Text>
          <Text size="small" weight="plus" className="font-mono" dir="ltr">
            {data.trackingCode || "-"}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("digipay.inquiry.fields.providerId")}
          </Text>
          <Text size="small" className="font-mono" dir="ltr">
            {data.providerId || "-"}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("digipay.inquiry.fields.destinationType")}
          </Text>
          <Text size="small">
            {destinationTypeLabel(data.destinationType, isFa)}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("digipay.inquiry.fields.destination")}
          </Text>
          <Text size="small" className="font-mono" dir="ltr">
            {data.destination || "-"}
          </Text>
        </div>
        {data.bankRefNumbers && data.bankRefNumbers.length > 0 && (
          <div className="sm:col-span-2">
            <Text size="xsmall" className="text-ui-fg-subtle">
              {t("digipay.inquiry.fields.bankRefNumbers")}
            </Text>
            <Text size="small" className="font-mono" dir="ltr">
              {data.bankRefNumbers.join(", ")}
            </Text>
          </div>
        )}
      </div>

      {data.additionalInfo && (
        <div className="px-4 py-3">
          <Text size="small" weight="plus" className="mb-2">
            {t("digipay.inquiry.creditBnplDetails")}
          </Text>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                prepaymentAmount
              </Text>
              <Text size="small">
                {formatRials(data.additionalInfo.prepaymentAmount, isFa)}
              </Text>
            </div>
            <div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                cashAmount
              </Text>
              <Text size="small">
                {formatRials(data.additionalInfo.cashAmount, isFa)}
              </Text>
            </div>
            <div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                creditAmount
              </Text>
              <Text size="small">
                {formatRials(data.additionalInfo.creditAmount, isFa)}
              </Text>
            </div>
            <div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                creditCashAmount
              </Text>
              <Text size="small">
                {formatRials(data.additionalInfo.creditCashAmount, isFa)}
              </Text>
            </div>
            <div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                needProviderSettlement
              </Text>
              <Badge
                size="2xsmall"
                color={
                  data.additionalInfo.needProviderSettlement ? "orange" : "grey"
                }
              >
                {data.additionalInfo.needProviderSettlement == null
                  ? "-"
                  : data.additionalInfo.needProviderSettlement
                    ? t("digipay.common.yes")
                    : t("digipay.common.no")}
              </Badge>
            </div>
          </div>
        </div>
      )}

      {inquiry.outcome === "failed" && (
        <div className="bg-ui-bg-subtle px-4 py-3">
          <Text size="small" className="text-ui-fg-error">
            {inquiry.errorDescription || t("digipay.inquiry.failedDefault")}
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle mt-1">
            {inquiry.documented
              ? t("digipay.inquiry.failedDocumentedHint")
              : t("digipay.inquiry.failedUndocumentedHint")}
          </Text>
        </div>
      )}

      {inquiry.outcome === "pending" && (
        <div className="bg-ui-bg-subtle px-4 py-3">
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("digipay.inquiry.pendingHint")}
          </Text>
        </div>
      )}
    </div>
  )
}

export const DigipayRefundInquirySection = () => {
  const { t, i18n } = useTranslation()
  const isFa = i18n.language?.startsWith("fa")
  const [inquiryId, setInquiryId] = useState("")
  const [refundType, setRefundType] = useState<"0" | "5" | "11" | "13">("13")
  const [result, setResult] = useState<AdminDigipayRefundInquiryOutcome | null>(
    null
  )

  const inquire = useDirectDigipayRefundInquiry({
    onSuccess: ({ inquiry }) => {
      setResult(inquiry)
    },
    onError: (err) => {
      toast.error(err.message)
    },
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!inquiryId.trim()) {
      toast.error(t("digipay.inquiry.missingIdError"))
      return
    }
    inquire.mutate({
      inquiry_id: inquiryId.trim(),
      refund_type: Number(refundType) as 0 | 5 | 11 | 13,
    })
  }

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("digipay.inquiry.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("digipay.inquiry.subtitle")}
        </Text>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-6 py-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <Label htmlFor="digipay-inquiry-id" size="small" weight="plus">
              {t("digipay.inquiry.inquiryIdLabel")}
            </Label>
            <Input
              id="digipay-inquiry-id"
              dir="ltr"
              value={inquiryId}
              onChange={(e) => setInquiryId(e.target.value)}
              placeholder="571000000098 / rfnd_..."
              className="mt-1"
            />
            <Text size="xsmall" className="text-ui-fg-subtle mt-1">
              {t("digipay.inquiry.inquiryIdWarning")}
            </Text>
          </div>

          <div>
            <Label htmlFor="digipay-inquiry-type" size="small" weight="plus">
              {t("digipay.inquiry.refundTypeLabel")}
            </Label>
            <div className="mt-1">
              <Select
                value={refundType}
                onValueChange={(value) =>
                  setRefundType(value as "0" | "5" | "11" | "13")
                }
              >
                <Select.Trigger id="digipay-inquiry-type">
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {DIGIPAY_REFUND_TYPE_OPTIONS.map((option) => (
                    <Select.Item
                      key={option.value}
                      value={String(option.value)}
                    >
                      {isFa ? option.labelFa : option.labelEn}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="small" isLoading={inquire.isPending}>
            {t("digipay.inquiry.submit")}
          </Button>
        </div>

        {result && <RefundInquiryResultCard inquiry={result} />}
      </form>
    </Container>
  )
}
