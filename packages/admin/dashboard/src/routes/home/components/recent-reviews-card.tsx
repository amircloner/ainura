import { StarSolid } from "@medusajs/icons"
import type { HttpTypes } from "@medusajs/types"
import { Heading, Text, clx } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Skeleton } from "../../../components/common/skeleton"
import { formatDashboardCount } from "../utils"

type RecentReviewsCardProps = {
  reviews: HttpTypes.AdminProductReview[]
  isLoading: boolean
  isError: boolean
}

const getReviewStatusClass = (status: HttpTypes.AdminProductReview["status"]) => {
  if (status === "approved") {
    return "wc-status-processing"
  }

  if (status === "rejected") {
    return "wc-status-failed"
  }

  return "wc-status-pending"
}

export const RecentReviewsCard = ({
  reviews,
  isLoading,
  isError,
}: RecentReviewsCardProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"

  return (
    <section className="wc-metabox overflow-hidden">
      <div className="wc-metabox-header flex items-center justify-between gap-3">
        <Heading level="h2" className="text-[14px] font-semibold">
          {t("dashboardHome.recentReviews.title")}
        </Heading>
        <Link
          to="/reviews"
          className="text-[12px] font-medium text-ui-fg-interactive hover:underline"
        >
          {t("dashboardHome.actions.viewAll")}
        </Link>
      </div>

      {isLoading ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-3 p-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="p-6 text-center">
          <Text size="small" className="text-ui-fg-subtle">
            {t("dashboardHome.errors.reviewsLoadFailed")}
          </Text>
        </div>
      ) : reviews.length === 0 ? (
        <div role="status" className="p-6 text-center">
          <Text size="small" className="text-ui-fg-subtle">
            {t("reviews.empty")}
          </Text>
        </div>
      ) : (
        <ul className="divide-y divide-ui-border-base">
          {reviews.slice(0, 5).map((review) => (
            <li key={review.id} className="flex flex-col gap-1.5 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Text size="small" weight="plus" className="truncate">
                    {review.customer_name}
                  </Text>
                  {review.rating != null && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#94660c] tabular-nums">
                      <StarSolid className="size-3 text-[#f0a500]" />
                      {formatDashboardCount(review.rating, lang)}
                    </span>
                  )}
                </div>
                <span
                  className={clx(
                    "wc-status-pill",
                    getReviewStatusClass(review.status)
                  )}
                >
                  {t(`reviews.status.${review.status}`)}
                </span>
              </div>
              {review.product?.title && (
                <Link
                  to={`/products/${review.product_id}`}
                  className="truncate text-[12px] text-ui-fg-interactive hover:underline"
                >
                  {review.product.title}
                </Link>
              )}
              <Text size="xsmall" className="line-clamp-2 text-ui-fg-subtle">
                {review.content}
              </Text>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
