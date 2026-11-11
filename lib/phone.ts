/**
 * Indian mobile number helpers.
 *
 * The rule that matters: a country-code prefix (`91`) is only a prefix when the
 * raw input has more than 10 digits. Stripping `91` unconditionally turns a
 * valid number like `9123456789` into 8 digits, and truncating with
 * `slice(0, 10)` before stripping turns `+91 72638 02255` into the wrong
 * number `9172638022`.
 */

const COUNTRY_CODE = '91'

/** Reduce any Indian phone input to at most 10 digits, handling +91 / 0. */
export function toIndianMobile(raw: string | null | undefined): string {
  let digits = (raw ?? '').replace(/\D/g, '')

  if (digits.length > 10) {
    if (digits.startsWith(COUNTRY_CODE)) digits = digits.slice(COUNTRY_CODE.length)
    else if (digits.startsWith('0')) digits = digits.slice(1)
  }

  return digits.slice(-10)
}

/** Same rules as toIndianMobile, but capped at 10 for use in an input mask. */
export function sanitizePhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '')

  if (digits.length > 10) {
    if (digits.startsWith(COUNTRY_CODE)) digits = digits.slice(COUNTRY_CODE.length)
    else if (digits.startsWith('0')) digits = digits.slice(1)
  }

  return digits.slice(0, 10)
}

export function isValidIndianMobile(phone: string | null | undefined): boolean {
  return /^[6-9]\d{9}$/.test(toIndianMobile(phone))
}

/** `+91 98765 43210`, or the raw value when it is not a valid mobile. */
export function formatIndianMobile(phone: string | null | undefined): string {
  const digits = toIndianMobile(phone)
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  return (phone ?? '').trim()
}
