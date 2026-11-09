'use client'

import { GoogleTagManager, GoogleAnalytics } from '@next/third-parties/google'
import { useCookieConsent } from '@/components/consent/CookieConsentProvider'

export default function ConsentGatedGoogle() {
  const { consent } = useCookieConsent()
  if (!consent?.analytics) return null
  return (
    <>
      <GoogleTagManager gtmId="GTM-TGV9SXQR" />
      <GoogleAnalytics gaId="G-M9DYCV2WQ0" />
    </>
  )
}
