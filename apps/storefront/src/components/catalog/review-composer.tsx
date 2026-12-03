"use client"

import { useId, useRef, useState } from "react"
import { submitReview } from "@/lib/medusa"
import { Icon, Media, Modal } from "../layout/ui"
import { ANONYMOUS_REVIEW_NAME, readReviewDraft } from "./review-draft"
import "./review-composer.css"

export function ReviewComposer({
  productId,
  productTitle,
  productImage,
  customerName,
  onClose,
  onSubmitted,
}: {
  productId: string
  productTitle: string
  productImage?: string
  customerName: string
  onClose: () => void
  onSubmitted: () => void
}) {
  const id = useId()
  const [content, setContent] = useState("")
  const [anonymous, setAnonymous] = useState(false)
  const [panel, setPanel] = useState<"identity" | "rules" | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const sending = useRef(false)
  const hideName = anonymous || !customerName
  const displayName = hideName ? ANONYMOUS_REVIEW_NAME : customerName

  return (
    <Modal
      label="ثبت دیدگاه"
      className="ds-review-composer"
      closeIcon="arrow"
      onClose={() => {
        if (!sending.current) onClose()
      }}
    >
      <div className="ds-review-product">
        <Media src={productImage} alt="" eager />
        <p>{productTitle}</p>
      </div>

      <form
        className="ds-review-draft"
        onSubmit={async (event) => {
          event.preventDefault()
          if (sending.current) return
          const draft = readReviewDraft(
            new FormData(event.currentTarget),
            hideName
          )
          if (!draft) return
          sending.current = true
          setPending(true)
          setError("")
          try {
            await submitReview(productId, draft)
            onSubmitted()
          } catch {
            setError("ثبت دیدگاه ممکن نبود. دوباره تلاش کنید.")
          } finally {
            sending.current = false
            setPending(false)
          }
        }}
      >
        <div className="ds-review-draft-fields">
          <label htmlFor={`${id}-content`}>
            متن دیدگاه:<span aria-hidden="true">*</span>
          </label>
          <div className="ds-review-editor">
            <textarea
              id={`${id}-content`}
              name="content"
              required
              maxLength={2000}
              rows={5}
              placeholder="نظر خود را در مورد این کالا با کاربران دیگر به اشتراک بگذارید..."
              value={content}
              onChange={(event) => setContent(event.target.value)}
              readOnly={pending}
            />
            <div className="ds-review-signature">
              <strong>{displayName}</strong>
              <button
                type="button"
                aria-haspopup="dialog"
                disabled={pending}
                onClick={() => setPanel("identity")}
              >
                {hideName ? "ارسال ناشناس" : "ارسال با نام شما"}{" "}
                <Icon name="down" size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="ds-review-draft-footer">
          {error && (
            <p role="alert" className="ds-review-draft-error">
              {error}
            </p>
          )}
          <button type="submit" disabled={pending || !content.trim()}>
            {pending ? "در حال ارسال…" : "ثبت دیدگاه"}
          </button>
          <p>
            ثبت دیدگاه به معنی موافقت با{" "}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setPanel("rules")}
            >
              قوانین انتشار آینورا
            </button>{" "}
            است.
          </p>
        </div>
      </form>

      {panel === "identity" && (
        <Modal
          className="ds-review-popover"
          label="نحوهٔ نمایش دیدگاه‌ها"
          onClose={() => setPanel(null)}
        >
          <fieldset
            className="ds-review-identity"
            aria-label="نحوهٔ نمایش دیدگاه"
          >
            <label>
              <input
                type="radio"
                name="review-identity"
                checked={hideName}
                onChange={() => setAnonymous(true)}
              />
              <span>
                <strong>ارسال ناشناس</strong>
                <small>
                  دیدگاه شما در صفحهٔ محصول با عنوان{" "}
                  <b>{ANONYMOUS_REVIEW_NAME}</b> نمایش داده می‌شود.
                </small>
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="review-identity"
                checked={!hideName}
                disabled={!customerName}
                onChange={() => setAnonymous(false)}
              />
              <span>
                <strong>ارسال با نام شما</strong>
                <small>
                  {customerName ? (
                    <>
                      دیدگاه شما در صفحهٔ محصول با نام <b>{customerName}</b>{" "}
                      نمایش داده می‌شود.
                    </>
                  ) : (
                    "برای استفاده از این گزینه، نام خود را در حساب کاربری تکمیل کنید."
                  )}
                </small>
              </span>
            </label>
          </fieldset>
        </Modal>
      )}
      {panel === "rules" && (
        <Modal
          className="ds-review-popover"
          label="قوانین انتشار آینورا"
          onClose={() => setPanel(null)}
        >
          <ul className="ds-review-rules">
            <li>دیدگاه را دربارهٔ همین کالا و تجربهٔ استفاده از آن بنویسید.</li>
            <li>
              اطلاعات شخصی یا تماس خود و دیگران را در متن دیدگاه وارد نکنید.
            </li>
            <li>دیدگاه پس از بررسی در صفحهٔ محصول نمایش داده می‌شود.</li>
          </ul>
        </Modal>
      )}
    </Modal>
  )
}
