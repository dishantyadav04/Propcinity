export default function AdvisorWorkspaceLoading() {
  return (
    <div className="max-w-6xl space-y-6" aria-busy="true" aria-live="polite">
      <div className="h-8 w-56 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-28 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
        <div className="h-28 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
        <div className="h-28 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
      </div>
      <div className="h-72 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
    </div>
  )
}
