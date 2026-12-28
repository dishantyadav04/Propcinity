import LandmarkManager from '@/components/admin/LandmarkManager'

export default function AdminLandmarksPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Nearby Landmarks
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Add schools, hospitals, metros, IT parks, and malls once with coordinates. Driving distances are automatically calculated via OSRM and stored on each project.
        </p>
      </div>
      <LandmarkManager />
    </div>
  )
}
