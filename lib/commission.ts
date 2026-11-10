/**
 * Two-band commission maths.
 *
 * A project's rule is: `rate` percent on the first `threshold` rupees, then
 * `tierRate` percent on the remainder. A missing/zero threshold means the base
 * rate applies to the whole deal. Values are INR and rates are percentages.
 */

export type CommissionRule = {
  rate: number | null | undefined
  threshold: number | null | undefined
  tierRate: number | null | undefined
}

export const EMPTY_COMMISSION_RULE: Required<CommissionRule> = {
  rate: 0,
  threshold: 0,
  tierRate: 0,
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function nonNegative(value: number | null | undefined): number {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}

/** Commission in INR for a single closed deal. */
export function computeCommission(
  value: number | null | undefined,
  rule: CommissionRule,
): number {
  const dealValue = nonNegative(value)
  if (dealValue === 0) return 0

  const rate = nonNegative(rule.rate)
  const threshold = nonNegative(rule.threshold)
  const tierRate = rule.tierRate === null || rule.tierRate === undefined
    ? rate
    : nonNegative(rule.tierRate)

  if (threshold === 0 || dealValue <= threshold) {
    return round2((dealValue * rate) / 100)
  }

  return round2(
    (threshold * rate) / 100 + ((dealValue - threshold) * tierRate) / 100,
  )
}

/** Turn nullable DB columns into a rule, with an optional global fallback. */
export function resolveCommissionRule(
  project: CommissionRule,
  fallback: CommissionRule = EMPTY_COMMISSION_RULE,
): Required<CommissionRule> {
  const pick = (
    value: number | null | undefined,
    fallbackValue: number | null | undefined,
  ) => nonNegative(value ?? fallbackValue)

  return {
    rate: pick(project.rate, fallback.rate),
    threshold: pick(project.threshold, fallback.threshold),
    tierRate: pick(project.tierRate, fallback.tierRate),
  }
}
