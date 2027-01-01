"use client"

import Link from "next/link"
import { useState } from "react"
import { blogPath } from "@/lib/blog"
import { useCommerce } from "@/lib/commerce"
import { submitBlogComment } from "@/lib/medusa"

export function CommentForm({ slug }: { slug: string }) {
  const { accountReady, customer } = useCommerce()
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")

  if (!accountReady) return <p role="status">در حال بررسی حساب کاربری…</p>
  if (!customer || customer.has_account === false) {
    const query = new URLSearchParams({ next: `${blogPath(slug)}#comments` })
    return <Link className="store-button" href={`/account?${query}`}>ورود برای ثبت دیدگاه</Link>
  }

  return (
    <form
      className="grid justify-items-start gap-3"
      aria-busy={sending}
      onSubmit={async (event) => {
        event.preventDefault()
        if (sending || !text.trim()) return
        setSending(true)
        setError("")
        try {
          await submitBlogComment(slug, text)
          setText("")
          setSent(true)
        } catch {
          setError("ثبت دیدگاه ممکن نشد. کمی بعد دوباره تلاش کنید.")
        } finally {
          setSending(false)
        }
      }}
    >
      <label htmlFor="blog-comment">دیدگاه شما</label>
      <textarea
        className="w-full resize-y border border-(--ds-grey-300) p-3 leading-7"
        id="blog-comment"
        rows={4}
        required
        maxLength={2000}
        value={text}
        readOnly={sending}
        onChange={(event) => {
          setSent(false)
          setError("")
          setText(event.target.value)
        }}
      />
      <button className="store-button" type="submit" disabled={sending || !text.trim()}>
        {sending ? "در حال ارسال…" : "ارسال دیدگاه"}
      </button>
      {error && <p className="text-(--store-accent)" role="alert">{error}</p>}
      {sent && <p role="status">دیدگاه شما ثبت شد و در انتظار تأیید است.</p>}
    </form>
  )
}
