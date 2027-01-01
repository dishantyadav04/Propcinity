'use client';

import { useState, useEffect } from "react";
import { ArrowLeft, User, Phone, Mail, MapPin, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import SectionContainer from "@/components/layout/SectionContainer";
import { toast } from "sonner";

import { storage, STORAGE_KEYS } from "@/lib/storage";
import { stampIntent, pushIntent } from '@/lib/cloud-sync';
import { useGuestMode } from "@/hooks/useGuestMode";
import { sanitizePhoneInput } from '@/lib/phone';
import type { UserIntent } from "@/types/user";

// PLACEHOLDER: Photo upload feature (camera button, R2 upload, avatar URL persistence)
if (process.env.NODE_ENV === 'development') {
  console.warn('[personal-info] Incomplete feature: photo upload')
}

export default function PersonalInfoPage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    city: '',
  });

  useEffect(() => {
    if (isChecking) return;
    if (isGuest) router.replace('/onboarding');
  }, [isGuest, isChecking, router]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const saved = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      if (saved) {
        setForm({
          name: saved.name || '',
          phone: saved.phone || '',
          email: saved.email || '',
          city: saved.city || '',
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (isGuest) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
      </div>
    );
  }

  const handleSave = async () => {
    setIsEditing(false);
    // Write to localStorage
    const saved = storage.get<Record<string, unknown> | null>(STORAGE_KEYS.USER_INTENT, null);
    if (saved) {
      const updated = stampIntent({ ...saved, ...form });
      storage.set(STORAGE_KEYS.USER_INTENT, updated);
      void pushIntent(updated); // other devices pick it up on their next sync
    } else {
      storage.set(STORAGE_KEYS.USER_INTENT, stampIntent(form));
    }
    // Write to Supabase
    try {
      const { createClient } = await import('@/lib/supabase');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('user_profiles').upsert(
          { id: user.id, display_name: form.name, phone: form.phone, city: form.city, updated_at: new Date().toISOString() },
          { onConflict: 'id' }
        );
      }
    } catch {
      // Supabase write failure is non-critical — localStorage still works
    }
    toast.success('Profile updated');
  };

  const fields = [
    { icon: User, label: 'Full name', key: 'name', type: 'text', placeholder: 'Your full name' },
    { icon: Phone, label: 'Phone number', key: 'phone', type: 'tel', placeholder: '10-digit mobile number' },
    { icon: Mail, label: 'Email address', key: 'email', type: 'email', placeholder: 'name@example.com' },
    { icon: MapPin, label: 'City', key: 'city', type: 'text', placeholder: 'Your city' },
  ] as const;

  const initials = form.name
    ? form.name.split(' ').filter(Boolean).map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()
    : 'U';

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <SectionContainer className="max-w-3xl py-6 space-y-6">
        {/* Back button */}
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back
        </button>

        {/* Page header */}
        <div className="flex items-center justify-between gap-4">
          <h1
            className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Personal Information
          </h1>
          <button
            type="button"
            onClick={isEditing ? handleSave : () => setIsEditing(true)}
            className={`px-4 py-2 rounded-[var(--radius-xs)] text-sm font-semibold transition-colors duration-150 ${
              isEditing
                ? 'bg-[var(--primary-strong)] text-white hover:bg-[#AD2E00]'
                : 'bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]'
            }`}
          >
            {isEditing ? 'Save' : 'Edit'}
          </button>
        </div>

        {/* Identity summary band */}
        <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 flex items-center gap-4">
          <div
            className="relative h-14 w-14 shrink-0 rounded-[var(--radius-sm)] bg-[var(--surface-dark)] text-[var(--text-inverse)] flex items-center justify-center text-lg font-bold"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {initials}
            {isEditing && null /* PLACEHOLDER: Photo upload feature — implementing camera button, file upload to R2, and avatar URL persistence */}
          </div>
          <div className="min-w-0">
            <p
              className="font-bold text-[var(--text-primary)] text-lg truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {form.name || 'Your name'}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">Propcinity buyer account</p>
          </div>
        </div>

        {/* Form fields */}
        <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
          {fields.map((field) => {
            const inputId = `personal-info-${field.key}`;
            return (
              <div
                key={field.key}
                className="px-5 py-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <field.icon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  {isEditing ? (
                    <label htmlFor={inputId} className="text-xs font-semibold text-[var(--text-secondary)]">
                      {field.label}
                    </label>
                  ) : (
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      {field.label}
                    </p>
                  )}
                </div>
                {isEditing ? (
                  <input
                    id={inputId}
                    type={field.type}
                    value={form[field.key]}
                    onChange={e => {
                      const value = field.key === 'phone'
                        ? sanitizePhoneInput(e.target.value)
                        : e.target.value;
                      setForm(prev => ({ ...prev, [field.key]: value }));
                    }}
                    placeholder={field.placeholder}
                    className={`w-full px-3.5 py-2 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20 ${
                      field.key === 'phone' ? 'font-mono' : ''
                    }`}
                  />
                ) : (
                  <p className={`text-sm font-semibold text-[var(--text-primary)] pl-5 ${field.key === 'phone' ? 'font-mono' : ''}`}>
                    {form[field.key] || 'Not set'}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-xs text-[var(--text-muted)] text-center">
          Your personal information is encrypted and never shared without your consent.
        </p>
      </SectionContainer>
    </div>
  );
}
