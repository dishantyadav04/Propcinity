export default function ToolsLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6" aria-busy="true">
      <div className="h-8 w-40 animate-pulse rounded-[var(--radius-xs)] bg-[var(--surface-raised)]" />
      <div className="h-12 w-2/3 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
        <div className="h-80 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
      </div>
    </div>
  )
}
