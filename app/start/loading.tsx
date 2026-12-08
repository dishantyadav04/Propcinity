export default function StartLoading() {
  return (
    <div className="mx-auto max-w-xl space-y-6 px-4 py-10" aria-busy="true">
      <div className="h-3 w-full animate-pulse rounded-full bg-[var(--surface-raised)]" />
      <div className="h-10 w-3/4 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      <div className="h-56 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
    </div>
  )
}
