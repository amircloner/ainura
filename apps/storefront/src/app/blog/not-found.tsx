import Link from "next/link"

export default function BlogNotFound() {
  return (
    <main className="store-wrap store-page">
      <div className="store-empty">
        <h1>این صفحه از مجله پیدا نشد.</h1>
        <Link className="store-button" href="/blog">بازگشت به مجله</Link>
      </div>
    </main>
  )
}
