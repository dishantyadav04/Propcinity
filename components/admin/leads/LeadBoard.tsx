'use client'

import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { Building2, CalendarDays, GripVertical } from 'lucide-react'
import { AdvisorAvatar, IntentBadge } from '@/components/admin/leads/shared'
import { BOARD_STATUSES, isOverdue } from '@/lib/lead-format'
import { relativeTime } from '@/lib/lead-sla'
import type { AdminLead, LeadStatus } from '@/types/admin-lead'

export default function LeadBoard({
  leads,
  onOpen,
  onMove,
}: {
  leads: AdminLead[]
  onOpen: (lead: AdminLead) => void
  onMove: (lead: AdminLead, status: LeadStatus) => void
}) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const activeLead = leads.find((lead) => lead.id === activeId) ?? null

  const onDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id))

  const onDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const over = event.over?.id
    if (!over) return
    const status = String(over) as LeadStatus
    const lead = leads.find((item) => item.id === String(event.active.id))
    if (!lead || lead.status === status) return
    onMove(lead, status)
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--text-muted)]">
        Drag cards between stages. Use the list view on smaller screens for the full details.
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-3">
          {BOARD_STATUSES.map((column) => {
            const columnLeads = leads.filter((lead) => lead.status === column.value)
            return (
              <BoardColumn
                key={column.value}
                status={column.value}
                label={column.label}
                leads={columnLeads}
                onOpen={onOpen}
              />
            )
          })}
        </div>
        <DragOverlay>
          {activeLead ? (
            <div className="w-72 rotate-1 rounded-[var(--radius)] border border-[var(--primary)] bg-[var(--surface)] p-3 shadow-[var(--shadow-lg)]">
              <BoardCardContent lead={activeLead} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  )
}

function BoardColumn({
  status,
  label,
  leads,
  onOpen,
}: {
  status: LeadStatus
  label: string
  leads: AdminLead[]
  onOpen: (lead: AdminLead) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <section
      ref={setNodeRef}
      aria-label={`${label}, ${leads.length} leads`}
      className={`min-h-[18rem] w-72 shrink-0 snap-start rounded-[var(--radius)] border p-2 transition-colors ${
        isOver
          ? 'border-[var(--primary)] bg-[var(--primary-light)]'
          : 'border-[var(--border)] bg-[var(--surface-raised)]/60'
      }`}
    >
      <header className="flex items-center justify-between gap-2 px-1.5 py-2">
        <h2 className="text-xs font-black uppercase tracking-widest text-[var(--text-secondary)]">{label}</h2>
        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-black tabular-nums text-[var(--text-muted)]">
          {leads.length}
        </span>
      </header>
      <div className="space-y-2">
        {leads.length === 0 ? (
          <p className="rounded-[var(--radius-xs)] border border-dashed border-[var(--border)] px-3 py-6 text-center text-xs text-[var(--text-muted)]">
            Drop a lead here
          </p>
        ) : leads.map((lead) => (
          <BoardCard key={lead.id} lead={lead} onOpen={onOpen} />
        ))}
      </div>
    </section>
  )
}

function BoardCard({ lead, onOpen }: { lead: AdminLead; onOpen: (lead: AdminLead) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id })

  return (
    <div
      ref={setNodeRef}
      className={`rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        type="button"
        onClick={() => onOpen(lead)}
        className="block w-full text-left"
        aria-label={`Open ${lead.name}`}
      >
        <BoardCardContent lead={lead} />
      </button>
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${lead.name} to another stage`}
        className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-[var(--radius-xs)] border border-dashed border-[var(--border)] text-[10px] font-bold text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
        Drag to move
      </button>
    </div>
  )
}

function BoardCardContent({ lead }: { lead: AdminLead }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <IntentBadge intent={lead.intent_label} score={lead.intent_score} />
        {lead.next_follow_up_at && (
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${isOverdue(lead.next_follow_up_at) ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}>
            <CalendarDays className="h-3 w-3" aria-hidden="true" />
            {relativeTime(lead.next_follow_up_at)}
          </span>
        )}
      </div>
      <div>
        <p className="font-black text-[var(--text-primary)]">{lead.name}</p>
        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--text-muted)]">
          <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          {lead.projects?.name ?? 'Project not chosen'}
        </p>
      </div>
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
        <AdvisorAvatar name={lead.advisors?.name} />
        {lead.advisors?.name ?? 'Unassigned'}
      </div>
    </div>
  )
}
