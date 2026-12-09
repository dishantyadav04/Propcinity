// TODO: flip to true when ready to launch Builder Score on public project pages
export const SHOW_BUILDER_SCORE = false

export type FeatureFlagKey =
  | 'consulting_shell'
  | 'decision_profile'
  | 'shortlist'
  | 'decision_room'
  | 'case_file'
  | 'advisor_platform'
  | 'verification'
  | 'tracking'
  | 'nearby_works_alerts'
  | 'after_sale_hub'

export type FeatureFlagMap = Record<FeatureFlagKey, boolean>

const FLAG_ENV_KEYS: Record<FeatureFlagKey, string> = {
  consulting_shell: 'NEXT_PUBLIC_FLAG_CONSULTING_SHELL',
  decision_profile: 'NEXT_PUBLIC_FLAG_DECISION_PROFILE',
  shortlist: 'NEXT_PUBLIC_FLAG_SHORTLIST',
  decision_room: 'NEXT_PUBLIC_FLAG_DECISION_ROOM',
  case_file: 'NEXT_PUBLIC_FLAG_CASE_FILE',
  advisor_platform: 'NEXT_PUBLIC_FLAG_ADVISOR_PLATFORM',
  verification: 'NEXT_PUBLIC_FLAG_VERIFICATION',
  tracking: 'NEXT_PUBLIC_FLAG_TRACKING',
  nearby_works_alerts: 'NEXT_PUBLIC_FLAG_NEARBY_WORKS_ALERTS',
  after_sale_hub: 'NEXT_PUBLIC_FLAG_AFTER_SALE_HUB',
}

function parseBoolFlag(value: string | undefined, fallback = false): boolean {
  if (value === undefined) return fallback
  const normalized = value.trim().toLowerCase()
  if (normalized === 'true' || normalized === '1') return true
  if (normalized === 'false' || normalized === '0') return false
  return fallback
}

/**
 * Pure evaluator for all consulting & advisor platform feature flags.
 * Every new surface defaults to false until explicitly flipped via environment variable.
 */
export function getFeatureFlags(
  env: Record<string, string | undefined> = process.env,
): FeatureFlagMap {
  return {
    consulting_shell: parseBoolFlag(env[FLAG_ENV_KEYS.consulting_shell], false),
    decision_profile: parseBoolFlag(env[FLAG_ENV_KEYS.decision_profile], false),
    shortlist: parseBoolFlag(env[FLAG_ENV_KEYS.shortlist], false),
    decision_room: parseBoolFlag(env[FLAG_ENV_KEYS.decision_room], false),
    case_file: parseBoolFlag(env[FLAG_ENV_KEYS.case_file], false),
    advisor_platform: parseBoolFlag(env[FLAG_ENV_KEYS.advisor_platform], false),
    verification: parseBoolFlag(env[FLAG_ENV_KEYS.verification], false),
    tracking: parseBoolFlag(env[FLAG_ENV_KEYS.tracking], false),
    nearby_works_alerts: parseBoolFlag(env[FLAG_ENV_KEYS.nearby_works_alerts], false),
    after_sale_hub: parseBoolFlag(env[FLAG_ENV_KEYS.after_sale_hub], false),
  }
}

export function isFeatureEnabled(
  flag: FeatureFlagKey,
  env?: Record<string, string | undefined>,
): boolean {
  if (env) return getFeatureFlags(env)[flag]
  return FLAGS[flag]
}

// Note: client components must read NEXT_PUBLIC_* via direct property access for static inlining.
export const FLAGS: FeatureFlagMap = {
  consulting_shell: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_CONSULTING_SHELL, false),
  decision_profile: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_DECISION_PROFILE, false),
  shortlist: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_SHORTLIST, false),
  decision_room: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_DECISION_ROOM, false),
  case_file: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_CASE_FILE, false),
  advisor_platform: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_ADVISOR_PLATFORM, false),
  verification: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_VERIFICATION, false),
  tracking: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_TRACKING, false),
  nearby_works_alerts: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_NEARBY_WORKS_ALERTS, false),
  after_sale_hub: parseBoolFlag(process.env.NEXT_PUBLIC_FLAG_AFTER_SALE_HUB, false),
}

export const FEATURE_FLAG_ENV_KEYS = FLAG_ENV_KEYS
