"use client"

export default function BlogError({ retry }: { retry: () => void }) {
  return (
    <main className="store-wrap store-page">
      <div className="store-empty">
        <h1 role="alert">مجله موقتاً در دسترس نیست.</h1>
        <button className="store-button" type="button" onClick={() => retry()}>
          تلاش دوباره
        </button>
      </div>
    </main>
  )
}
