export default function CaseLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8" aria-busy="true" aria-live="polite">
      <div className="h-9 w-56 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      <div className="h-20 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-64 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)] lg:col-span-2" />
        <div className="h-64 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
      </div>
    </div>
  )
}
