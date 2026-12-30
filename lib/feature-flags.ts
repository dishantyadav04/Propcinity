/**
 * Typed feature flags and operational kill-switches.
 *
 * Defaults are safe for production. Any flag can be toggled instantly via
 * environment variables without a code deploy:
 *   `FF_<FLAG_NAME>=true|false` (server) or `NEXT_PUBLIC_FF_<FLAG_NAME>=true|false` (client + server).
 */

export const FEATURE_FLAG_DEFAULTS = {
  ai_assistant: true,
  live_rera_lookup: true,
  loan_applications: true,
  nearby_places: true,
  dark_mode_system_default: true,
} as const

export type FeatureFlagName = keyof typeof FEATURE_FLAG_DEFAULTS

function parseBooleanEnv(value: string | undefined): boolean | null {
  if (value === undefined) return null
  const normalized = value.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false
  return null
}

/**
 * Evaluates a feature flag with precedence:
 * 1. `FF_<NAME>` (server-only override)
 * 2. `NEXT_PUBLIC_FF_<NAME>` (shared override)
 * 3. `FEATURE_FLAG_DEFAULTS[name]`
 */
export function isFeatureEnabled(
  flag: FeatureFlagName,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const upper = flag.toUpperCase()
  const serverOverride = parseBooleanEnv(env[`FF_${upper}`])
  if (serverOverride !== null) return serverOverride

  const publicOverride = parseBooleanEnv(env[`NEXT_PUBLIC_FF_${upper}`])
  if (publicOverride !== null) return publicOverride

  return FEATURE_FLAG_DEFAULTS[flag]
}

export function getAllFeatureFlags(
  env: Record<string, string | undefined> = process.env,
): Record<FeatureFlagName, boolean> {
  const out = {} as Record<FeatureFlagName, boolean>
  for (const key of Object.keys(FEATURE_FLAG_DEFAULTS) as FeatureFlagName[]) {
    out[key] = isFeatureEnabled(key, env)
  }
  return out
}
