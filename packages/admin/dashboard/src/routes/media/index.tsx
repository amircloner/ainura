import { Container, Heading } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { useResourcePermissions } from "../../hooks/use-resource-permissions"
import MediaBrowser from "./media-browser"

export const Component = () => {
  const { t, i18n } = useTranslation()
  const { canRead, isLoading } = useResourcePermissions("file")
  if (isLoading || !canRead) return null

  return (
    <Container className="min-w-0 p-0" dir={i18n.dir()}>
      <Heading level="h1" className="border-b px-4 py-4 sm:px-6">
        {t("mediaLibrary.domain")}
      </Heading>
      <MediaBrowser />
    </Container>
  )
}
