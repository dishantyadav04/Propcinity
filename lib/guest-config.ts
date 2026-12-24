// Guest access limits — single source of truth.
// Value-first progressive disclosure: guests can filter, sort, browse projects,
// compare side-by-side, inspect factual dossiers, and build a local shortlist.
// Account creation is prompted only for cross-device sync and live AI chat.

export const MAX_COMPARE_PROJECTS = 4

export const GUEST_LIMITS = {
  explore: {
    visibleCards: Infinity,      // Full catalog browsable without upfront auth wall
    filtersAllowed: true,        // Filters unlocked for all visitors
    sortAllowed: true,           // Sort unlocked for all visitors
    mapAllowed: true,            // Grid/List/Map views unlocked
  },
  compare: {
    visibleRows: Infinity,       // Full side-by-side comparison unlocked
  },
  project: {
    freeTabs: ['overview', 'pricing', 'floor-plans', 'location', 'builder'],
    lockedTabs: [] as readonly string[],
    emiLocked: false,            // Finance calculator works locally without sign-up
    aiLocked: true,              // Live AI advisor requires a free account (5/day quota)
    dashboardActionLocked: false, // Local shortlist works immediately; sync on sign-up
  },
} as const
