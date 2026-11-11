import { describe, expect, it } from 'vitest'
import {
  formatIndianMobile,
  isValidIndianMobile,
  sanitizePhoneInput,
  toIndianMobile,
} from '@/lib/phone'

describe('toIndianMobile', () => {
  it('keeps a bare 10-digit number unchanged', () => {
    expect(toIndianMobile('7263802255')).toBe('7263802255')
    expect(toIndianMobile('9123456789')).toBe('9123456789')
  })

  it('strips +91 and spacing from a full international number', () => {
    expect(toIndianMobile('+91 72638 02255')).toBe('7263802255')
    expect(toIndianMobile('+91-72638-02255')).toBe('7263802255')
    expect(toIndianMobile('917263802255')).toBe('7263802255')
  })

  it('strips a leading trunk zero', () => {
    expect(toIndianMobile('07263802255')).toBe('7263802255')
    expect(toIndianMobile('0 72638 02255')).toBe('7263802255')
  })

  it('does not eat a legitimate number that starts with 91', () => {
    expect(toIndianMobile('9123456789')).toBe('9123456789')
    expect(toIndianMobile('+919123456789')).toBe('9123456789')
  })

  it('handles junk and empty values', () => {
    expect(toIndianMobile(null)).toBe('')
    expect(toIndianMobile(undefined)).toBe('')
    expect(toIndianMobile('abc')).toBe('')
  })
})

describe('sanitizePhoneInput', () => {
  it('recovers the number when a pasted value includes +91', () => {
    expect(sanitizePhoneInput('+91 72638 02255')).toBe('7263802255')
    expect(sanitizePhoneInput('917263802255')).toBe('7263802255')
  })

  it('caps typing at 10 digits', () => {
    expect(sanitizePhoneInput('7263802255')).toBe('7263802255')
    expect(sanitizePhoneInput('72638022559')).toBe('7263802255')
  })
})

describe('isValidIndianMobile', () => {
  it('requires a 10-digit number starting 6-9', () => {
    expect(isValidIndianMobile('7263802255')).toBe(true)
    expect(isValidIndianMobile('+91 72638 02255')).toBe(true)
    expect(isValidIndianMobile('1263802255')).toBe(false)
    expect(isValidIndianMobile('72638022')).toBe(false)
    expect(isValidIndianMobile(null)).toBe(false)
  })
})

describe('formatIndianMobile', () => {
  it('formats 10 digits and normalises stray prefixes', () => {
    expect(formatIndianMobile('7263802255')).toBe('+91 72638 02255')
    expect(formatIndianMobile('+917263802255')).toBe('+91 72638 02255')
  })

  it('returns the raw value when it cannot be interpreted', () => {
    expect(formatIndianMobile('123')).toBe('123')
    expect(formatIndianMobile(null)).toBe('')
  })
})
