'use client'

import { memo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { CollisionDetection, DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { Building2, CalendarDays } from 'lucide-react'
import { AdvisorAvatar, IntentBadge } from '@/components/admin/leads/shared'
import { BOARD_STATUSES, isOverdue } from '@/lib/lead-format'
import { relativeTime } from '@/lib/lead-sla'
import type { AdminLead, LeadStatus } from '@/types/admin-lead'

// Touch drags report the finger position, so prefer the column under the finger
// and only fall back to corner proximity for keyboard drags.
const collisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args)
  return pointerCollisions.length > 0 ? pointerCollisions : closestCorners(args)
}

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
  // A long press that starts a drag must not also fire the card's click handler.
  const suppressOpenRef = useRef(false)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Touch needs a press-and-hold so a quick swipe still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const activeLead = leads.find((lead) => lead.id === activeId) ?? null

  const releaseOpenSuppression = () => {
    // Browsers can dispatch the synthetic click slightly after touchend, so hold
    // the suppression briefly instead of releasing it on the next tick.
    window.setTimeout(() => {
      suppressOpenRef.current = false
    }, 300)
  }

  const onDragStart = (event: DragStartEvent) => {
    suppressOpenRef.current = true
    setActiveId(String(event.active.id))
  }

  const onDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    releaseOpenSuppression()
    const over = event.over?.id
    if (!over) return
    const status = String(over) as LeadStatus
    const lead = leads.find((item) => item.id === String(event.active.id))
    if (!lead || lead.status === status) return
    onMove(lead, status)
  }

  const onDragCancel = () => {
    setActiveId(null)
    releaseOpenSuppression()
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--text-muted)]">
        Drag cards between stages. On touch, press and hold a card, then drag.
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div
          className={`-mx-1 flex gap-3 overflow-x-auto overscroll-x-contain px-1 pb-3 ${
            activeId ? 'snap-none' : 'snap-x'
          }`}
        >
          {BOARD_STATUSES.map((column) => {
            const columnLeads = leads.filter((lead) => lead.status === column.value)
            return (
              <BoardColumn
                key={column.value}
                status={column.value}
                label={column.label}
                leads={columnLeads}
                onOpen={onOpen}
                suppressOpenRef={suppressOpenRef}
              />
            )
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeLead ? (
            <div className="w-[min(17rem,calc(100vw-2rem))] rotate-1 rounded-[var(--radius)] border border-[var(--primary)] bg-[var(--surface)] p-3 shadow-[var(--shadow-lg)]">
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
  suppressOpenRef,
}: {
  status: LeadStatus
  label: string
  leads: AdminLead[]
  onOpen: (lead: AdminLead) => void
  suppressOpenRef: RefObject<boolean>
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
        <h2 className="text-xs font-semibold text-[var(--text-secondary)]">{label}</h2>
        <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
          {leads.length}
        </span>
      </header>
      <div className="space-y-2">
        {leads.length === 0 ? (
          <p className="rounded-[var(--radius-xs)] border border-dashed border-[var(--border)] px-3 py-6 text-center text-xs text-[var(--text-muted)]">
            Drop a lead here
          </p>
        ) : leads.map((lead) => (
          <BoardCard key={lead.id} lead={lead} onOpen={onOpen} suppressOpenRef={suppressOpenRef} />
        ))}
      </div>
    </section>
  )
}

const BoardCard = memo(function BoardCard({
  lead,
  onOpen,
  suppressOpenRef,
}: {
  lead: AdminLead
  onOpen: (lead: AdminLead) => void
  suppressOpenRef: RefObject<boolean>
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id })

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onContextMenu={(event) => event.preventDefault()}
      className={`cursor-grab touch-manipulation select-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] [-webkit-touch-callout:none] active:cursor-grabbing ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        type="button"
        onClick={() => {
          if (suppressOpenRef.current) return
          onOpen(lead)
        }}
        onKeyDown={(event) => event.stopPropagation()}
        className="block w-full text-left"
        aria-label={`Open ${lead.name}`}
      >
        <BoardCardContent lead={lead} />
      </button>
    </div>
  )
})

const BoardCardContent = memo(function BoardCardContent({ lead }: { lead: AdminLead }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <IntentBadge intent={lead.intent_label} score={lead.intent_score} />
        {lead.next_follow_up_at && (
          <span className={`inline-flex items-center gap-1 text-xs font-bold ${isOverdue(lead.next_follow_up_at) ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}>
            <CalendarDays className="h-3 w-3" aria-hidden="true" />
            {relativeTime(lead.next_follow_up_at)}
          </span>
        )}
      </div>
      <div>
        <p className="font-bold text-[var(--text-primary)]">{lead.name}</p>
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
})
