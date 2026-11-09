// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

const configuredProductionTraceSampleRate = Number.parseFloat(
  process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? "0.15"
);
const productionTraceSampleRate = Number.isFinite(configuredProductionTraceSampleRate)
  ? configuredProductionTraceSampleRate
  : 0.15;

// Session Replay serialises every stylesheet and DOM node it records. On the
// data-dense admin screens (large tables and the project form) that work blocks
// the main thread for hundreds of milliseconds while scrolling, and it also
// captures lead PII. Keep Replay off the whole /admin area.
const isAdminRoute =
  typeof window !== "undefined" && window.location.pathname.startsWith("/admin");

Sentry.init({
  dsn: "https://cbf495551b261dd7a0f809052a464920@o4511584789921792.ingest.us.sentry.io/4511584914374656",

  // Add optional integrations for additional features
  integrations: isAdminRoute ? [] : [Sentry.replayIntegration()],

  // Known non-actionable noise from third-party in-app browsers (Facebook/Instagram,
  // and similar embedded WebViews) whose own JS bridges fail independently of our code.
  ignoreErrors: [
    "Error invoking postMessage: Java object is gone",
    /Java object is gone/i,
    /JavaScript interface object.*collected/i,
  ],

  // Keep local traces complete while avoiding 100% production tracing on mobile clients.
  tracesSampleRate: process.env.NODE_ENV === "production" ? productionTraceSampleRate : 1,
  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Define how likely Replay events are sampled.
  // This sets the sample rate to be 10%. You may want this to be 100% while
  // in development and sample at a lower rate in production
  replaysSessionSampleRate: isAdminRoute ? 0 : 0.1,

  // Define how likely Replay events are sampled when an error occurs.
  replaysOnErrorSampleRate: isAdminRoute ? 0 : 1.0,

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
