import { BuildingStorefront, Spinner } from "@medusajs/icons"
import type { AuthTypes } from "@medusajs/types"
import { Heading, InlineTip, Text } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { Trans, useTranslation } from "react-i18next"
import { Link, useLocation, useNavigate } from "react-router-dom"

import { useAuthProviders } from "../../hooks/api"
import { useExtension } from "../../providers/extension-provider"
import { CloudAuthLogin } from "./components/cloud-auth-login"
import { EmailPassLogin } from "./components/email-pass-login"
import { MfaChallengeCard } from "./components/mfa-challenge-card"
import { SsoLogin } from "./components/sso-login"
import { hasEmailPassProvider } from "./utils"

const resolveStorefrontUrl = () => {
  if (typeof __STOREFRONT_URL__ === "string" && __STOREFRONT_URL__.trim()) {
    return __STOREFRONT_URL__.trim()
  }

  return "http://localhost:8000"
}

export const Login = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { getWidgets } = useExtension()
  const [mfaChallenge, setMfaChallenge] =
    useState<AuthTypes.AuthMfaChallengeDTO | null>(null)
  const [mfaSuccessHandler, setMfaSuccessHandler] = useState<
    ((token: string) => void | Promise<void>) | null
  >(null)

  const from = location.state?.from?.pathname || "/"
  const storefrontUrl = resolveStorefrontUrl()

  const { providers, isLoading: isProvidersLoading } = useAuthProviders()

  const providerList = useMemo(() => providers ?? [], [providers])
  const isEmailPassInstalled = useMemo(
    () => hasEmailPassProvider(providerList),
    [providerList]
  )

  const handleMfaChallenge = (
    challenge: AuthTypes.AuthMfaChallengeDTO,
    onSuccess: (token: string) => void | Promise<void>
  ) => {
    setMfaChallenge(challenge)
    setMfaSuccessHandler(() => onSuccess)
  }

  if (mfaChallenge) {
    return (
      <div className="wc-login-canvas flex min-h-dvh w-dvw items-center justify-center p-4">
        <MfaChallengeCard
          challenge={mfaChallenge}
          onSuccess={(token) => {
            if (mfaSuccessHandler) {
              return mfaSuccessHandler(token)
            }

            navigate(from, { replace: true })
          }}
          onBack={() => {
            setMfaChallenge(null)
            setMfaSuccessHandler(null)
          }}
        />
      </div>
    )
  }

  return (
    <div className="wc-login-canvas flex min-h-dvh w-dvw flex-col items-center justify-center p-4">
      <div className="flex w-full max-w-[360px] flex-col items-center">
        <div className="mb-5 flex flex-col items-center gap-y-2.5 text-center">
          <div className="flex size-14 items-center justify-center rounded-[6px] bg-[var(--wc-brand)] text-white shadow-sm">
            <BuildingStorefront className="size-7" />
          </div>
          <div>
            <Heading level="h1" className="text-[20px] font-bold">
              {t("login.title")}
            </Heading>
            <Text size="small" className="mt-1 text-ui-fg-subtle">
              {t("login.hint")}
            </Text>
          </div>
        </div>

        <div className="wc-login-card flex w-full flex-col gap-y-3 p-6">
          {getWidgets("login.before").map((Component, i) => {
            return <Component key={i} />
          })}
          {isProvidersLoading ? (
            <div className="flex w-full items-center justify-center py-6">
              <Spinner className="animate-spin text-ui-fg-subtle" />
            </div>
          ) : !providerList.length ? (
            <div>
              <InlineTip label={t("general.tip")}>
                {t("auth.login.noProviders")}
              </InlineTip>
            </div>
          ) : (
            isEmailPassInstalled && (
              <EmailPassLogin onMfaChallenge={handleMfaChallenge} />
            )
          )}
          {getWidgets("login.after").map((Component, i) => {
            return <Component key={i} />
          })}
          <CloudAuthLogin onMfaChallenge={handleMfaChallenge} />
          <SsoLogin
            providers={providerList}
            onMfaChallenge={handleMfaChallenge}
          />
        </div>

        <div className="mt-5 flex w-full flex-col items-center gap-y-2 text-[13px]">
          {isEmailPassInstalled && (
            <span className="text-ui-fg-muted">
              <Trans
                i18nKey="login.forgotPassword"
                components={[
                  <Link
                    key="reset-password-link"
                    to="/reset-password"
                    className="font-medium text-ui-fg-interactive outline-hidden transition-fg hover:text-ui-fg-interactive-hover focus-visible:underline"
                  />,
                ]}
              />
            </span>
          )}
          <a
            href={storefrontUrl}
            className="text-ui-fg-subtle transition-colors hover:text-ui-fg-interactive"
          >
            {t("login.backToStore")}
          </a>
        </div>
      </div>
    </div>
  )
}
