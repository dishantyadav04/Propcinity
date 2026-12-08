export default function ShortlistLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-10 sm:px-6" aria-busy="true">
      <div className="h-10 w-64 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-56 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
      ))}
    </div>
  )
}
