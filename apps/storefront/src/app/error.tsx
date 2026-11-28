"use client"

export default function StorefrontError({ reset }: { reset: () => void }) {
  return (
    <main className="store-wrap store-page">
      <div className="store-empty">
        <h1>سرویس موقتاً در دسترس نیست</h1>
        <button className="store-button" type="button" onClick={reset}>
          تلاش دوباره
        </button>
      </div>
    </main>
  )
}
