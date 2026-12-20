'use client';

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function SavedPage() {
  const router = useRouter();
  useEffect(() => {
    toast('Your saved projects live in the Dashboard');
    router.replace('/dashboard');
  }, [router]);

  return (
    <div className="min-h-[60vh] bg-[var(--background)] flex items-center justify-center px-4">
      <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--primary-strong)]" aria-hidden="true" />
        <span>Redirecting to your dashboard...</span>
      </div>
    </div>
  );
}
