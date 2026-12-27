'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Mail, MapPin, Phone, Send, CheckCircle2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { DEFAULT_CONTACT_SETTINGS, type SiteContactSettings } from '@/lib/site-settings-defaults'

export default function ContactPage() {
  const router = useRouter()
  const [contact, setContact] = useState<SiteContactSettings>(DEFAULT_CONTACT_SETTINGS)
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/site-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: { contact?: SiteContactSettings } } | null) => {
        if (alive && d?.settings?.contact) setContact(d.settings.contact)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!form.name.trim() || !form.message.trim()) {
      toast.error('Please fill in your name and message.')
      return
    }
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error('Failed')
      setSubmitted(true)
      toast.success("Message sent. We'll get back to you soon.")
    } catch {
      toast.error('Could not send your message. Check your connection and try again, or email contact@propcinity.in.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const fieldClass =
    'w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25'

  const labelClass = 'block text-xs font-semibold text-[var(--text-secondary)]'

  if (submitted) {
    return (
      <div className="architectural-grid flex min-h-[70vh] items-center justify-center bg-[var(--background)] px-4 py-16">
        <div className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow)]">
          <div className="mx-auto mb-4 flex items-center justify-center text-[var(--success)]">
            <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          </div>
          <h1
            className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Message Received
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Thanks for reaching out, {form.name.split(' ')[0]}. We usually respond within 24 hours.
          </p>
          <button
            type="button"
            onClick={() => router.back()}
            className="mt-6 inline-flex items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[#AE2E00]"
          >
            Go Back
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Editorial header */}
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <button
            type="button"
            onClick={() => router.back()}
            className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>

          <div className="space-y-3">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary-strong)]">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Direct response within 24 hours
            </p>
            <h1
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Contact Us
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Have a question, feedback, or partnership inquiry? Drop us a message and we&apos;ll respond within 24 hours.
            </p>
          </div>
        </div>
      </header>

      <main className="long-form mx-auto max-w-3xl space-y-8 px-4 py-10 pb-28 sm:px-6 sm:py-12">
        {/* Direct contact details */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
              <Mail className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
              Email
            </p>
            <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
              <a href={`mailto:${contact.contactEmail || contact.generalEmail}`} className="hover:text-[var(--primary-strong)] hover:underline">
                {contact.contactEmail || contact.generalEmail}
              </a>
            </p>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
              <MapPin className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
              Location
            </p>
            <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
              {contact.address || 'Pune, Maharashtra'}
            </p>
            {contact.phone && (
              <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-secondary)]">
                <Phone className="h-3 w-3 text-[var(--primary-strong)]" aria-hidden="true" />
                <a href={`tel:${contact.phone}`} className="hover:underline">
                  {contact.phone}
                </a>
              </p>
            )}
          </div>
        </div>

        {/* Contact form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)] sm:p-8"
        >
          <div className="border-b border-[var(--border)] pb-4">
            <h2
              className="text-lg font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Send a Message
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Fields marked with * are required.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="contact-name" className={labelClass}>
                Full Name <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="contact-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={form.name}
                onChange={handleChange}
                placeholder="Rahul Sharma"
                className={fieldClass}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contact-phone" className={labelClass}>
                Phone Number
              </label>
              <input
                id="contact-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="+91 98765 43210"
                className={fieldClass}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-email" className={labelClass}>
              Email Address
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="rahul@example.com"
              className={fieldClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-subject" className={labelClass}>
              Subject
            </label>
            <select
              id="contact-subject"
              name="subject"
              value={form.subject}
              onChange={handleChange}
              className={fieldClass}
            >
              <option value="">Select a topic</option>
              <option value="property_inquiry">Property Inquiry</option>
              <option value="partnership">Builder / Partnership</option>
              <option value="feedback">Feedback</option>
              <option value="support">Technical Support</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-message" className={labelClass}>
              Message <span className="text-[var(--danger)]">*</span>
            </label>
            <textarea
              id="contact-message"
              name="message"
              required
              value={form.message}
              onChange={handleChange}
              rows={5}
              placeholder="Tell us how we can help..."
              className={`${fieldClass} resize-y`}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-3 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[#AE2E00] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Sending...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                Send Message
              </>
            )}
          </button>
        </form>

        {/* Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--border)] pt-6 sm:flex-row">
          <p className="text-xs text-[var(--text-muted)]">
            &copy; {new Date().getFullYear()} Propcinity. All rights reserved.
          </p>
          <div className="flex items-center gap-5 text-xs font-semibold">
            <Link
              href="/privacy-policy"
              className="text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--primary-strong)]"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-and-conditions"
              className="text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--primary-strong)]"
            >
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
