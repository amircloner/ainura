export function demoShippingOptions(subtotal: number) {
  return [
    {
      id: "demo-standard",
      name: "ارسال عادی",
      amount: subtotal >= 2_500_000 ? 0 : 85_000,
    },
    { id: "demo-express", name: "ارسال سریع", amount: 145_000 },
  ]
}

export function demoDeliveryDays(start: number, express: boolean) {
  return Array.from(
    { length: express ? 1 : 8 },
    (_, index) => new Date(start + (index + (express ? 1 : 3)) * 86_400_000)
  )
}
