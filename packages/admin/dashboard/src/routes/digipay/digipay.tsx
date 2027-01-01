import { Container, Heading, Tabs, Text } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { useDigipaySettings } from "../../hooks/api/digipay"
import { useStorePermissions } from "../../hooks/use-resource-permissions"
import { DigipayRefundInquirySection } from "./digipay-refund-inquiry-section"
import { DigipaySettingsForm } from "./digipay-settings-form"
import { DigipayTransactionsSection } from "./digipay-transactions-section"

export const DigipayPage = () => {
  const { t } = useTranslation()
  const { canUpdate } = useStorePermissions()
  const { settings, isLoading, isError, error } = useDigipaySettings()

  return (
    <div className="flex flex-col gap-y-4">
      <Container className="px-6 py-4">
        <Heading>{t("digipay.domain")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("digipay.subtitle")}
        </Text>
      </Container>

      <Tabs defaultValue="settings">
        <Tabs.List>
          <Tabs.Trigger value="settings">
            {t("digipay.tabs.settings")}
          </Tabs.Trigger>
          <Tabs.Trigger value="transactions">
            {t("digipay.tabs.transactions")}
          </Tabs.Trigger>
          <Tabs.Trigger value="refund-inquiry">
            {t("digipay.tabs.refundInquiry")}
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="settings" className="mt-4">
          {isLoading && (
            <Container className="px-6 py-8">
              <Text size="small" className="text-ui-fg-subtle">
                {t("digipay.common.loading")}
              </Text>
            </Container>
          )}
          {isError && (
            <Container className="px-6 py-6">
              <Text size="small" className="text-ui-fg-error">
                {error?.message || t("digipay.settings.loadError")}
              </Text>
            </Container>
          )}
          {settings && (
            <DigipaySettingsForm settings={settings} canUpdate={canUpdate} />
          )}
        </Tabs.Content>

        <Tabs.Content value="transactions" className="mt-4">
          <DigipayTransactionsSection canManage={canUpdate} />
        </Tabs.Content>

        <Tabs.Content value="refund-inquiry" className="mt-4">
          <DigipayRefundInquirySection />
        </Tabs.Content>
      </Tabs>
    </div>
  )
}
