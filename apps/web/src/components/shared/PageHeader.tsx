export function PageHeader({ eyebrow, title, description, action }: Readonly<{ eyebrow?: string; title: string; description?: string; action?: React.ReactNode }>) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div>{eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}<h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.035em] text-[var(--foreground)] md:text-[2.5rem]">{title}</h1>{description ? <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">{description}</p> : null}</div>
      {action}
    </div>
  );
}
