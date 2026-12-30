# UI/UX Polish and Premium UI

Use this reference when auditing or building frontend experience, visual polish, accessibility, forms, dashboards, or advanced user workflows.

## Loading, Feedback, and State Clarity

- **Add skeleton loaders** matching final layout shapes instead of blank screens or generic spinners.
- **Add optimistic UI** for fast, predictable actions (likes, toggles, reorders) with clean rollback on failure.
- **Prevent layout shifts (CLS)** by reserving explicit `width`/`height` or `aspect-ratio` on images, embeds, and dynamic slots.
- **Create proper empty states** explaining why nothing is shown and offering a clear primary action.
- **Add error states with retry** that preserve user context and allow one-click recovery.
- **Add feedback on button clicks** (loading spinner, disabled in-flight state, pressed styling) to prevent double submits.
- **Add toast messages** for brief, non-blocking confirmations (and reserve inline errors for actionable failures).
- **Show clear form errors** inline next to the offending field, keeping valid inputs intact.
- **Say why a button is disabled** via helper text or tooltip so users know what condition is missing.
- **Add an undo button** for reversible destructive actions (delete, archive, move) before permanent commit.
- **Warn about unsaved changes** on route transitions and `beforeunload`.
- **Autosave and restore drafts** locally or server-side so refreshes or drops never lose long work.

## Responsive Layout, Tokens, and Accessibility

- **Make layouts responsive** across mobile, tablet, and desktop breakpoints.
- **Use container queries** so reusable components adapt to their parent container rather than just the viewport.
- **Use shared design tokens** (CSS variables for color, spacing, radius, type scale, z-index) for consistency.
- **Add a dark mode** driven by semantic tokens and respecting `prefers-color-scheme`.
- **Improve color contrast** to meet WCAG AA (at least 4.5:1 for normal text, 3:1 for large text/UI icons).
- **Add keyboard navigation** with visible focus rings, logical tab order, and Escape-to-close support.
- **Restore focus after a dialog** closes back to the trigger element that opened it.
- **Respect reduced motion** via `@media (prefers-reduced-motion: reduce)`.
- **Test pages at 400% zoom** to confirm no horizontal overflow, clipping, or overlapping controls.
- **Keep scroll position** when navigating back or returning from detail views.
- **Add smooth page transitions** that feel fast and never block input.

## Power-User and Premium Workflows

- **Add a `Ctrl+K` / `Cmd+K` command palette** for keyboard-first navigation and quick actions.
- **Add an onboarding tour** that guides first-time users to their first meaningful outcome without nagging.
- **Hide advanced options** behind progressive disclosure so default screens stay simple.
- **Break long forms into steps** (multi-step wizard) with progress indicators and per-step validation.
- **Add filters to search** (faceted filtering, sorting, and clear-all chips).
- **Add saved views to tables** so users can persist filter/sort/column combinations.
- **Add deep links to every screen** (URL reflects route, tab, filters, pagination, and selected item).
- **Add breadcrumbs to pages** for deep hierarchies so users never lose context.
- **Add tooltips to icon-only buttons** describing the action (and shortcut if any).
- **Add bulk actions** (multi-select checkboxes + floating action bar) for repetitive admin/list tasks.
- **Show dates, times, numbers, and money by country/locale** using `Intl` APIs.
- **Support multiple languages (i18n)** with externalized strings, plural rules, and RTL readiness where needed.
- **Add an offline mode** (service worker caching + queued writes/sync banner) when field or flaky-network usage matters.
- **Add a version history** allowing users to inspect and restore earlier revisions of important records.
- **Add a notification inbox** alongside real-time alerts so users can review missed updates.
- **Add notification preferences** per channel (in-app, email, push) and event type.
- **Let users arrange the dashboard** (reorder/hide/resize widgets) when serving diverse personas.
- **Show who is editing right now** (live presence indicators) on collaborative records.
