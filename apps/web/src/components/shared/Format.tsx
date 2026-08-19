export function Money({ amount, currency = "INR" }: Readonly<{ amount: string | number; currency?: string }>) {
  return <>{new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount))}</>;
}

export function DateTime({ value, dateOnly = false }: Readonly<{ value: string | Date; dateOnly?: boolean }>) {
  const options: Intl.DateTimeFormatOptions = dateOnly ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" };
  return <time dateTime={new Date(value).toISOString()}>{new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "Asia/Kolkata" }).format(new Date(value))}</time>;
}
