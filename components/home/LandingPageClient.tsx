'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import LandingHero from './LandingHero'
import StartWhereYouAre from './StartWhereYouAre'
import FourStagesSection from './FourStagesSection'
import YourAdvisorSection from './YourAdvisorSection'
import PlatformToolsSection from './PlatformToolsSection'
import HowWeEarnSection from './HowWeEarnSection'
import LandingFaqSection from './LandingFaqSection'
import LandingClosingCta from './LandingClosingCta'

const CallbackRequestSheet = dynamic(
  () => import('@/components/conversion/CallbackRequestSheet'),
  { ssr: false },
)

export default function LandingPageClient() {
  const [callbackOpen, setCallbackOpen] = useState(false)
  const openAdvisorSheet = () => setCallbackOpen(true)

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--background)]">
      <LandingHero onTalkToAdvisor={openAdvisorSheet} />
      <StartWhereYouAre onTalkToAdvisor={openAdvisorSheet} />
      <FourStagesSection onTalkToAdvisor={openAdvisorSheet} />
      <YourAdvisorSection />
      <PlatformToolsSection />
      <HowWeEarnSection />
      <LandingFaqSection />
      <LandingClosingCta onTalkToAdvisor={openAdvisorSheet} />

      <CallbackRequestSheet
        isOpen={callbackOpen}
        onClose={() => setCallbackOpen(false)}
        triggerSource="landing_page"
      />
    </div>
  )
}
