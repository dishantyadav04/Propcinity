// Shown instantly while /explore loads, so the click never feels frozen.
export default function ExploreLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 animate-pulse" aria-busy="true" aria-label="Loading properties">
      <div className="h-8 w-56 rounded bg-[var(--surface-raised)] mb-2" />
      <div className="h-4 w-72 rounded bg-[var(--surface-raised)] mb-6" />
      <div className="flex gap-2 mb-6">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="h-9 w-24 rounded-full bg-[var(--surface-raised)]" />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map(i => (
          <div key={i} className="rounded-[var(--radius)] border border-[var(--border)] overflow-hidden bg-[var(--surface)]">
            <div className="h-48 bg-[var(--surface-raised)]" />
            <div className="p-4 space-y-3">
              <div className="h-5 w-3/4 rounded bg-[var(--surface-raised)]" />
              <div className="h-4 w-1/2 rounded bg-[var(--surface-raised)]" />
              <div className="h-8 w-1/3 rounded bg-[var(--surface-raised)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
