export default function DecisionRoomLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6" aria-busy="true">
      <div className="h-10 w-72 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-96 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)] lg:col-span-8" />
        <div className="h-72 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)] lg:col-span-4" />
      </div>
    </div>
  )
}
