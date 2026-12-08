export default function AdvisorsLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6" aria-busy="true">
      <div className="space-y-3">
        <div className="h-4 w-32 animate-pulse rounded bg-[var(--surface-raised)]" />
        <div className="h-12 w-2/3 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-72 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
        ))}
      </div>
    </div>
  )
}
