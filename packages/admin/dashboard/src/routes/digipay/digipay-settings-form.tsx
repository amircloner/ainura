import {
  Badge,
  Button,
  Checkbox,
  Container,
  Copy,
  Heading,
  Input,
  Label,
  Select,
  Switch,
  Text,
  toast,
} from "@medusajs/ui"
import { type FormEvent, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type AdminDigipaySettings,
  useTestDigipayConnection,
  useUpdateDigipaySettings,
} from "../../hooks/api/digipay"
import {
  DIGIPAY_PRODUCT_TYPE_OPTIONS,
  DIGIPAY_PURCHASE_TYPE_OPTIONS,
  formatEpochDate,
} from "./constants"

type Props = {
  settings: AdminDigipaySettings
  canUpdate: boolean
}

export const DigipaySettingsForm = ({ settings, canUpdate }: Props) => {
  const { t, i18n } = useTranslation()
  const isFa = i18n.language?.startsWith("fa")

  const [enabled, setEnabled] = useState(settings.enabled)
  const [apiUrl, setApiUrl] = useState(settings.api_url)
  const [callbackUrl, setCallbackUrl] = useState(settings.callback_url ?? "")
  const [storefrontOrigin, setStorefrontOrigin] = useState(
    settings.storefront_origin ?? ""
  )
  const [redirectOrigins, setRedirectOrigins] = useState(
    settings.redirect_origins.join(", ")
  )
  const [digipayVersion, setDigipayVersion] = useState(settings.digipay_version)
  const [maxPayableSeconds, setMaxPayableSeconds] = useState(
    String(settings.max_payable_seconds)
  )
  const [allowedTypes, setAllowedTypes] = useState<number[]>(
    settings.allowed_purchase_types
  )
  const [defaultProductType, setDefaultProductType] = useState(
    String(settings.default_product_type)
  )
  const [autoDelivery, setAutoDelivery] = useState(
    settings.auto_delivery_on_fulfillment
  )
  const [refundEnabled, setRefundEnabled] = useState(settings.refund_enabled)
  const [merchantReady, setMerchantReady] = useState(settings.merchant_ready)
  const [panelRefundsApproved, setPanelRefundsApproved] = useState(
    settings.panel_refunds_approved
  )
  const [clientId, setClientId] = useState(settings.client_id ?? "")
  const [clientSecret, setClientSecret] = useState("")
  const [username, setUsername] = useState(settings.username ?? "")
  const [password, setPassword] = useState("")

  useEffect(() => {
    setEnabled(settings.enabled)
    setApiUrl(settings.api_url)
    setCallbackUrl(settings.callback_url ?? "")
    setStorefrontOrigin(settings.storefront_origin ?? "")
    setRedirectOrigins(settings.redirect_origins.join(", "))
    setDigipayVersion(settings.digipay_version)
    setMaxPayableSeconds(String(settings.max_payable_seconds))
    setAllowedTypes(settings.allowed_purchase_types)
    setDefaultProductType(String(settings.default_product_type))
    setAutoDelivery(settings.auto_delivery_on_fulfillment)
    setRefundEnabled(settings.refund_enabled)
    setMerchantReady(settings.merchant_ready)
    setPanelRefundsApproved(settings.panel_refunds_approved)
    setClientId(settings.client_id ?? "")
    setUsername(settings.username ?? "")
  }, [settings])

  const updateSettings = useUpdateDigipaySettings({
    onSuccess: () => {
      setClientSecret("")
      setPassword("")
      toast.success(t("digipay.settings.savedToast"))
    },
    onError: (err) => {
      toast.error(err.message)
    },
  })

  const testConnection = useTestDigipayConnection({
    onSuccess: ({ result }) => {
      if (result.ok) {
        toast.success(result.message)
      } else {
        toast.error(result.message)
      }
    },
    onError: (err) => {
      toast.error(err.message)
    },
  })

  const togglePurchaseType = (typeValue: number) => {
    setAllowedTypes((prev) => {
      if (prev.includes(typeValue)) {
        return prev.filter((item) => item !== typeValue)
      }
      return [...prev, typeValue]
    })
  }

  const handleSave = (event: FormEvent) => {
    event.preventDefault()
    const origins = redirectOrigins
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
    const maxSec = Number(maxPayableSeconds)

    updateSettings.mutate({
      enabled,
      api_url: apiUrl.trim(),
      callback_url: callbackUrl.trim() || null,
      storefront_origin: storefrontOrigin.trim() || null,
      redirect_origins: origins,
      digipay_version: digipayVersion.trim(),
      max_payable_seconds: Number.isFinite(maxSec) ? maxSec : 1800,
      allowed_purchase_types: allowedTypes,
      default_product_type: Number(defaultProductType),
      auto_delivery_on_fulfillment: autoDelivery,
      refund_enabled: refundEnabled,
      merchant_ready: merchantReady,
      panel_refunds_approved: panelRefundsApproved,
      client_id: clientId.trim() || null,
      ...(clientSecret.trim() ? { client_secret: clientSecret.trim() } : {}),
      username: username.trim() || null,
      ...(password.trim() ? { password: password.trim() } : {}),
    })
  }

  const sourceBadge =
    settings.credential_source === "database"
      ? t("digipay.settings.sourceDatabase")
      : settings.credential_source === "env"
        ? t("digipay.settings.sourceEnv")
        : t("digipay.settings.sourceNone")

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-y-4">
      <Container className="divide-y p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Heading level="h2">
                {t("digipay.settings.connectionTitle")}
              </Heading>
              <Badge color={settings.enabled ? "green" : "grey"} size="2xsmall">
                {settings.enabled
                  ? t("digipay.settings.statusActive")
                  : t("digipay.settings.statusInactive")}
              </Badge>
              <Badge color="blue" size="2xsmall">
                {sourceBadge}
              </Badge>
            </div>
            <Text size="small" className="text-ui-fg-subtle">
              {t("digipay.settings.connectionSubtitle")}
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="small"
              disabled={!canUpdate}
              isLoading={testConnection.isPending}
              onClick={() => testConnection.mutate()}
            >
              {t("digipay.settings.testConnection")}
            </Button>
            <Button
              type="submit"
              size="small"
              disabled={!canUpdate}
              isLoading={updateSettings.isPending}
            >
              {t("actions.save")}
            </Button>
          </div>
        </div>

        {settings.last_tested_at && (
          <div className="bg-ui-bg-subtle flex flex-wrap items-center justify-between gap-2 px-6 py-2.5">
            <div className="flex items-center gap-2">
              <Badge
                size="2xsmall"
                color={settings.last_test_status === "ok" ? "green" : "red"}
              >
                {settings.last_test_status === "ok"
                  ? t("digipay.settings.testOk")
                  : t("digipay.settings.testFailed")}
              </Badge>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {settings.last_test_message}
              </Text>
            </div>
            <Text size="xsmall" className="text-ui-fg-muted">
              {formatEpochDate(settings.last_tested_at, isFa)}
            </Text>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-2">
          <div className="border-ui-border-base flex items-center justify-between rounded-lg border px-4 py-3 md:col-span-2">
            <div>
              <Label htmlFor="digipay-enabled" size="small" weight="plus">
                {t("digipay.settings.enableGateway")}
              </Label>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {t("digipay.settings.enableGatewayHint")}
              </Text>
            </div>
            <Switch
              id="digipay-enabled"
              disabled={!canUpdate}
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>

          <div>
            <Label htmlFor="digipay-api-url" size="small" weight="plus">
              {t("digipay.settings.apiUrl")}
            </Label>
            <Input
              id="digipay-api-url"
              dir="ltr"
              disabled={!canUpdate}
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://api.mydigipay.com/digipay/api"
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="digipay-version" size="small" weight="plus">
              Digipay-Version (yyyy-MM-dd)
            </Label>
            <Input
              id="digipay-version"
              dir="ltr"
              disabled={!canUpdate}
              value={digipayVersion}
              onChange={(e) => setDigipayVersion(e.target.value)}
              placeholder="2022-02-02"
              className="mt-1"
            />
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="digipay-callback-url" size="small" weight="plus">
                {t("digipay.settings.callbackUrl")}
              </Label>
              {callbackUrl && <Copy content={callbackUrl} />}
            </div>
            <Input
              id="digipay-callback-url"
              dir="ltr"
              disabled={!canUpdate}
              value={callbackUrl}
              onChange={(e) => setCallbackUrl(e.target.value)}
              placeholder="https://api.yourdomain.com/payments/installments/digipay/callback"
              className="mt-1"
            />
            <Text size="xsmall" className="text-ui-fg-subtle mt-1">
              {t("digipay.settings.callbackUrlHint")}
            </Text>
          </div>

          <div>
            <Label
              htmlFor="digipay-storefront-origin"
              size="small"
              weight="plus"
            >
              {t("digipay.settings.storefrontOrigin")}
            </Label>
            <Input
              id="digipay-storefront-origin"
              dir="ltr"
              disabled={!canUpdate}
              value={storefrontOrigin}
              onChange={(e) => setStorefrontOrigin(e.target.value)}
              placeholder="https://yourdomain.com"
              className="mt-1"
            />
          </div>

          <div>
            <Label
              htmlFor="digipay-redirect-origins"
              size="small"
              weight="plus"
            >
              {t("digipay.settings.redirectOrigins")}
            </Label>
            <Input
              id="digipay-redirect-origins"
              dir="ltr"
              disabled={!canUpdate}
              value={redirectOrigins}
              onChange={(e) => setRedirectOrigins(e.target.value)}
              placeholder="https://www.mydigipay.com, https://api.mydigipay.com"
              className="mt-1"
            />
          </div>
        </div>
      </Container>

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">{t("digipay.settings.credentialsTitle")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("digipay.settings.credentialsSubtitle")}
          </Text>
        </div>

        <div className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-2">
          <div>
            <Label htmlFor="digipay-client-id" size="small" weight="plus">
              Client ID
            </Label>
            <Input
              id="digipay-client-id"
              dir="ltr"
              disabled={!canUpdate}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="client_id"
              className="mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="digipay-client-secret" size="small" weight="plus">
                Client Secret
              </Label>
              <Badge
                size="2xsmall"
                color={settings.has_client_secret ? "green" : "grey"}
              >
                {settings.has_client_secret
                  ? t("digipay.settings.secretConfigured")
                  : t("digipay.settings.secretEmpty")}
              </Badge>
            </div>
            <Input
              id="digipay-client-secret"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              disabled={!canUpdate}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={
                settings.has_client_secret
                  ? t("digipay.settings.secretLeaveBlank")
                  : "client_secret"
              }
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="digipay-username" size="small" weight="plus">
              Username
            </Label>
            <Input
              id="digipay-username"
              dir="ltr"
              disabled={!canUpdate}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="merchant_username"
              className="mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="digipay-password" size="small" weight="plus">
                Password
              </Label>
              <Badge
                size="2xsmall"
                color={settings.has_password ? "green" : "grey"}
              >
                {settings.has_password
                  ? t("digipay.settings.secretConfigured")
                  : t("digipay.settings.secretEmpty")}
              </Badge>
            </div>
            <Input
              id="digipay-password"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              disabled={!canUpdate}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                settings.has_password
                  ? t("digipay.settings.secretLeaveBlank")
                  : "merchant_password"
              }
              className="mt-1"
            />
          </div>
        </div>
      </Container>

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">{t("digipay.settings.upgTitle")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("digipay.settings.upgSubtitle")}
          </Text>
        </div>

        <div className="flex flex-col gap-4 px-6 py-4">
          <div>
            <Text size="small" weight="plus" className="mb-2">
              {t("digipay.settings.allowedTypesLabel")}
            </Text>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DIGIPAY_PURCHASE_TYPE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="border-ui-border-base flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2"
                >
                  <Checkbox
                    disabled={!canUpdate}
                    checked={allowedTypes.includes(option.value)}
                    onCheckedChange={() => togglePurchaseType(option.value)}
                  />
                  <Text size="small">
                    {isFa ? option.labelFa : option.labelEn}
                  </Text>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="digipay-product-type" size="small" weight="plus">
                {t("digipay.settings.defaultProductType")}
              </Label>
              <div className="mt-1">
                <Select
                  disabled={!canUpdate}
                  value={defaultProductType}
                  onValueChange={setDefaultProductType}
                >
                  <Select.Trigger id="digipay-product-type">
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    {DIGIPAY_PRODUCT_TYPE_OPTIONS.map((option) => (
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
              <Label htmlFor="digipay-max-payable" size="small" weight="plus">
                {t("digipay.settings.maxPayableSeconds")}
              </Label>
              <Input
                id="digipay-max-payable"
                type="number"
                min={60}
                max={86400}
                dir="ltr"
                disabled={!canUpdate}
                value={maxPayableSeconds}
                onChange={(e) => setMaxPayableSeconds(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="border-ui-border-base flex items-center justify-between rounded-lg border px-4 py-3">
              <div>
                <Label
                  htmlFor="digipay-auto-delivery"
                  size="small"
                  weight="plus"
                >
                  {t("digipay.settings.autoDelivery")}
                </Label>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {t("digipay.settings.autoDeliveryHint")}
                </Text>
              </div>
              <Switch
                id="digipay-auto-delivery"
                disabled={!canUpdate}
                checked={autoDelivery}
                onCheckedChange={setAutoDelivery}
              />
            </div>

            <div className="border-ui-border-base flex items-center justify-between rounded-lg border px-4 py-3">
              <div>
                <Label
                  htmlFor="digipay-refund-enabled"
                  size="small"
                  weight="plus"
                >
                  {t("digipay.settings.refundEnabled")}
                </Label>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {t("digipay.settings.refundEnabledHint")}
                </Text>
              </div>
              <Switch
                id="digipay-refund-enabled"
                disabled={!canUpdate}
                checked={refundEnabled}
                onCheckedChange={setRefundEnabled}
              />
            </div>

            <div className="border-ui-border-base flex items-center justify-between rounded-lg border px-4 py-3">
              <div>
                <Label
                  htmlFor="digipay-merchant-ready"
                  size="small"
                  weight="plus"
                >
                  {t("digipay.settings.merchantReady")}
                </Label>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {t("digipay.settings.merchantReadyHint")}
                </Text>
              </div>
              <Switch
                id="digipay-merchant-ready"
                disabled={!canUpdate}
                checked={merchantReady}
                onCheckedChange={setMerchantReady}
              />
            </div>

            <div className="border-ui-border-base flex items-center justify-between rounded-lg border px-4 py-3">
              <div>
                <Label
                  htmlFor="digipay-panel-refunds"
                  size="small"
                  weight="plus"
                >
                  {t("digipay.settings.panelRefundsApproved")}
                </Label>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {t("digipay.settings.panelRefundsApprovedHint")}
                </Text>
              </div>
              <Switch
                id="digipay-panel-refunds"
                disabled={!canUpdate}
                checked={panelRefundsApproved}
                onCheckedChange={setPanelRefundsApproved}
              />
            </div>
          </div>

          {!settings.receipt_secret_configured && (
            <div className="border-ui-border-error bg-ui-bg-subtle rounded-lg border px-4 py-3">
              <Text size="xsmall" className="text-ui-fg-error">
                {t("digipay.settings.missingReceiptSecretWarning")}
              </Text>
            </div>
          )}
        </div>
      </Container>
    </form>
  )
}
