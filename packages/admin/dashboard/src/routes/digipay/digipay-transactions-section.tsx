import {
  Badge,
  Button,
  Container,
  FocusModal,
  Heading,
  Input,
  Label,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { type FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type AdminDigipayRefundInquiryOutcome,
  type AdminDigipayTransaction,
  useCreateDigipayRefund,
  useDeliverDigipayAttempt,
  useDigipayTransactions,
  useInquireDigipayRefund,
} from "../../hooks/api/digipay"
import {
  DIGIPAY_REFUND_TYPE_OPTIONS,
  formatEpochDate,
  formatRials,
  paymentGatewayLabel,
  purchaseTypeLabel,
  refundTypeFromPurchase,
} from "./constants"
import { RefundInquiryResultCard } from "./digipay-refund-inquiry-section"

function stateBadgeColor(
  state: string
): "green" | "blue" | "orange" | "red" | "grey" {
  switch (state) {
    case "placed":
    case "verified":
    case "completed":
      return "green"
    case "pending":
    case "ready":
    case "verifying":
    case "submitted":
      return "blue"
    case "review":
      return "orange"
    case "failed":
      return "red"
    default:
      return "grey"
  }
}

export const DigipayTransactionsSection = ({
  canManage,
}: {
  canManage: boolean
}) => {
  const { t, i18n } = useTranslation()
  const isFa = i18n.language?.startsWith("fa")

  const [stateFilter, setStateFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [refundTarget, setRefundTarget] =
    useState<AdminDigipayTransaction | null>(null)
  const [refundAmount, setRefundAmount] = useState("")
  const [refundType, setRefundType] = useState<"0" | "5" | "11" | "13">("13")
  const [customerName, setCustomerName] = useState("")
  const [description, setDescription] = useState("")
  const [saleOrderId, setSaleOrderId] = useState("")
  const [lastInquiry, setLastInquiry] =
    useState<AdminDigipayRefundInquiryOutcome | null>(null)

  const { transactions, count, isLoading } = useDigipayTransactions({
    state: stateFilter === "all" ? undefined : stateFilter,
    q: search.trim() || undefined,
    limit: 50,
    offset: 0,
  })

  const deliverMutation = useDeliverDigipayAttempt({
    onSuccess: () => {
      toast.success(t("digipay.transactions.deliverSuccess"))
    },
    onError: (err) => {
      toast.error(err.message)
    },
  })

  const refundMutation = useCreateDigipayRefund({
    onSuccess: ({ inquiry }) => {
      if (inquiry) {
        setLastInquiry(inquiry)
      }
      setRefundTarget(null)
      toast.success(t("digipay.transactions.refundSubmitted"))
    },
    onError: (err) => {
      toast.error(err.message)
    },
  })

  const inquireMutation = useInquireDigipayRefund({
    onSuccess: ({ inquiry }) => {
      setLastInquiry(inquiry)
      toast.success(t("digipay.transactions.inquiryUpdated"))
    },
    onError: (err) => {
      toast.error(err.message)
    },
  })

  const openRefundModal = (tx: AdminDigipayTransaction) => {
    setRefundTarget(tx)
    setRefundAmount(String(tx.refundable_rials))
    setRefundType(
      String(refundTypeFromPurchase(tx.purchase_type)) as
        "0" | "5" | "11" | "13"
    )
    setCustomerName("")
    setDescription("")
    setSaleOrderId(tx.confirmation ?? tx.order_id ?? "")
  }

  const handleRefundSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!refundTarget) {
      return
    }
    const parsedAmount = Number(refundAmount)
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) {
      toast.error(t("digipay.transactions.invalidRefundAmount"))
      return
    }
    refundMutation.mutate({
      attempt_id: refundTarget.id,
      amount_rials: parsedAmount,
      refund_type: Number(refundType) as 0 | 5 | 11 | 13,
      ...(customerName.trim() ? { customer_name: customerName.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(saleOrderId.trim() ? { sale_order_id: saleOrderId.trim() } : {}),
      idempotency_key: crypto.randomUUID(),
    })
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h2">
            {t("digipay.transactions.title")} ({count})
          </Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("digipay.transactions.subtitle")}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            size="small"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("digipay.transactions.searchPlaceholder")}
            className="w-56"
          />
          <Select value={stateFilter} onValueChange={setStateFilter}>
            <Select.Trigger className="w-40">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="all">
                {t("digipay.transactions.stateAll")}
              </Select.Item>
              <Select.Item value="placed">placed</Select.Item>
              <Select.Item value="verified">verified</Select.Item>
              <Select.Item value="pending">pending</Select.Item>
              <Select.Item value="review">review</Select.Item>
              <Select.Item value="failed">failed</Select.Item>
            </Select.Content>
          </Select>
        </div>
      </div>

      {lastInquiry && (
        <div className="px-6 py-4">
          <div className="mb-2 flex items-center justify-between">
            <Text size="small" weight="plus">
              {t("digipay.transactions.lastInquiryResult")}
            </Text>
            <Button
              size="small"
              variant="transparent"
              onClick={() => setLastInquiry(null)}
            >
              {t("actions.close")}
            </Button>
          </div>
          <RefundInquiryResultCard inquiry={lastInquiry} />
        </div>
      )}

      <div className="overflow-x-auto">
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>
                {t("digipay.transactions.colOrder")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colTracking")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colType")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colAmount")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colState")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colDelivery")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colRefunds")}
              </Table.HeaderCell>
              <Table.HeaderCell>
                {t("digipay.transactions.colActions")}
              </Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {isLoading && (
              <Table.Row>
                <td colSpan={8} className="px-6 py-4">
                  <Text
                    size="small"
                    className="text-ui-fg-subtle py-4 text-center"
                  >
                    {t("digipay.common.loading")}
                  </Text>
                </td>
              </Table.Row>
            )}
            {!isLoading && transactions.length === 0 && (
              <Table.Row>
                <td colSpan={8} className="px-6 py-4">
                  <Text
                    size="small"
                    className="text-ui-fg-subtle py-6 text-center"
                  >
                    {t("digipay.transactions.empty")}
                  </Text>
                </td>
              </Table.Row>
            )}
            {transactions.map((tx) => {
              const latestDelivery = tx.deliveries[0]
              return (
                <Table.Row key={tx.id}>
                  <Table.Cell>
                    <div className="flex flex-col">
                      <Text size="small" weight="plus" dir="ltr">
                        {tx.confirmation
                          ? `#${tx.confirmation}`
                          : (tx.order_id ?? "-")}
                      </Text>
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {formatEpochDate(tx.created_at, isFa)}
                      </Text>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col">
                      <Text size="xsmall" className="font-mono" dir="ltr">
                        {tx.tracking_code || "-"}
                      </Text>
                      {tx.rrn && (
                        <Text
                          size="xsmall"
                          className="text-ui-fg-muted font-mono"
                          dir="ltr"
                        >
                          RRN: {tx.rrn}
                        </Text>
                      )}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col gap-1">
                      <Text size="xsmall">
                        {purchaseTypeLabel(tx.purchase_type, isFa)}
                      </Text>
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {paymentGatewayLabel(tx.payment_gateway, isFa)}
                      </Text>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col">
                      <Text size="small">
                        {formatRials(tx.amount_rials, isFa)}
                      </Text>
                      {tx.refunded_rials > 0 && (
                        <Text size="xsmall" className="text-ui-fg-subtle">
                          {t("digipay.transactions.refundedPrefix")}{" "}
                          {formatRials(tx.refunded_rials, isFa)}
                        </Text>
                      )}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge size="2xsmall" color={stateBadgeColor(tx.state)}>
                      {tx.state}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    {!tx.delivery_required ? (
                      <Text size="xsmall" className="text-ui-fg-muted">
                        {t("digipay.transactions.deliveryNotRequired")}
                      </Text>
                    ) : latestDelivery ? (
                      <Badge
                        size="2xsmall"
                        color={stateBadgeColor(latestDelivery.state)}
                      >
                        {latestDelivery.state}
                      </Badge>
                    ) : (
                      <Badge size="2xsmall" color="grey">
                        {t("digipay.transactions.notDelivered")}
                      </Badge>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    {tx.refunds.length === 0 ? (
                      <Text size="xsmall" className="text-ui-fg-muted">
                        -
                      </Text>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {tx.refunds.map((op) => {
                          const opAmount = Number(op.payload?.amount ?? 0)
                          return (
                            <div
                              key={op.id}
                              className="flex items-center gap-1.5"
                            >
                              <Badge
                                size="2xsmall"
                                color={stateBadgeColor(op.state)}
                              >
                                {op.state}
                              </Badge>
                              <Text size="xsmall">
                                {formatRials(opAmount, isFa)}
                              </Text>
                              <Button
                                type="button"
                                size="small"
                                variant="transparent"
                                isLoading={inquireMutation.isPending}
                                onClick={() => inquireMutation.mutate(op.id)}
                              >
                                {t("digipay.transactions.inquireAction")}
                              </Button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1.5">
                      {canManage &&
                        tx.delivery_required &&
                        tx.tracking_code &&
                        latestDelivery?.state !== "completed" &&
                        ["placed", "verified"].includes(tx.state) && (
                          <Button
                            type="button"
                            size="small"
                            variant="secondary"
                            isLoading={deliverMutation.isPending}
                            onClick={() =>
                              deliverMutation.mutate({ attemptId: tx.id })
                            }
                          >
                            {t("digipay.transactions.deliverAction")}
                          </Button>
                        )}
                      {canManage &&
                        tx.tracking_code &&
                        tx.refundable_rials > 0 &&
                        ["placed", "verified"].includes(tx.state) && (
                          <Button
                            type="button"
                            size="small"
                            variant="secondary"
                            onClick={() => openRefundModal(tx)}
                          >
                            {t("digipay.transactions.refundAction")}
                          </Button>
                        )}
                    </div>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table>
      </div>

      <FocusModal
        open={Boolean(refundTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRefundTarget(null)
          }
        }}
      >
        <FocusModal.Content className="w-[min(calc(100%-2rem),36rem)]">
          <form onSubmit={handleRefundSubmit} className="flex flex-col">
            <FocusModal.Header>
              <FocusModal.Title>
                {t("digipay.transactions.refundModalTitle")}
              </FocusModal.Title>
            </FocusModal.Header>
            <FocusModal.Body className="flex flex-col gap-4 p-6">
              {refundTarget && (
                <>
                  <div className="bg-ui-bg-subtle rounded-md p-3">
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      saleTrackingCode:{" "}
                      <span className="font-mono" dir="ltr">
                        {refundTarget.tracking_code}
                      </span>
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {t("digipay.transactions.refundableRemaining")}:{" "}
                      {formatRials(refundTarget.refundable_rials, isFa)}
                    </Text>
                  </div>

                  <div>
                    <Label
                      htmlFor="digipay-refund-amount"
                      size="small"
                      weight="plus"
                    >
                      {t("digipay.transactions.refundAmountRials")}
                    </Label>
                    <Input
                      id="digipay-refund-amount"
                      type="number"
                      min={1}
                      max={refundTarget.refundable_rials}
                      dir="ltr"
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label
                      htmlFor="digipay-refund-type"
                      size="small"
                      weight="plus"
                    >
                      {t("digipay.inquiry.refundTypeLabel")}
                    </Label>
                    <div className="mt-1">
                      <Select
                        value={refundType}
                        onValueChange={(v) =>
                          setRefundType(v as "0" | "5" | "11" | "13")
                        }
                      >
                        <Select.Trigger id="digipay-refund-type">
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

                  <div>
                    <Label
                      htmlFor="digipay-refund-customer"
                      size="small"
                      weight="plus"
                    >
                      {t("digipay.transactions.customerNameOptional")}
                    </Label>
                    <Input
                      id="digipay-refund-customer"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label
                      htmlFor="digipay-refund-desc"
                      size="small"
                      weight="plus"
                    >
                      {t("digipay.transactions.descriptionOptional")}
                    </Label>
                    <Input
                      id="digipay-refund-desc"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="mt-1"
                    />
                  </div>

                  {refundType === "0" && (
                    <div>
                      <Label
                        htmlFor="digipay-refund-sale-order"
                        size="small"
                        weight="plus"
                      >
                        additionalInfo.saleOrderId (Debit)
                      </Label>
                      <Input
                        id="digipay-refund-sale-order"
                        dir="ltr"
                        value={saleOrderId}
                        onChange={(e) => setSaleOrderId(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  )}
                </>
              )}
            </FocusModal.Body>
            <FocusModal.Footer>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setRefundTarget(null)}
              >
                {t("actions.cancel")}
              </Button>
              <Button
                type="submit"
                size="small"
                isLoading={refundMutation.isPending}
              >
                {t("digipay.transactions.submitRefund")}
              </Button>
            </FocusModal.Footer>
          </form>
        </FocusModal.Content>
      </FocusModal>
    </Container>
  )
}
