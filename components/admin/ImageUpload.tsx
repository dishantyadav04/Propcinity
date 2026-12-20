'use client';

import { useState } from "react";
import { Upload, X, Loader2, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { adminFetch } from '@/lib/admin-fetch';

interface ImageUploadProps {
  onUpload: (url: string) => void;
  value?: string[];
  onRemove: (url: string) => void;
  /** Used to build descriptive alt text, e.g. "Project Gallery". Defaults to "Uploaded image". */
  label?: string;
}

export default function ImageUpload({ onUpload, value = [], onRemove, label = 'Uploaded image' }: ImageUploadProps) {
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Upload failed");
      }
      const data = await response.json();
      onUpload(data.url);
      toast.success("Image uploaded successfully");
    } catch (err: any) {
      toast.error(err.message || "Upload failed. Check console for details.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {value.map((url, index) => (
          <div key={url} className="group relative aspect-square overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)]">
            <img src={url} alt={`${label} ${index + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              aria-label={`Remove ${label} ${index + 1}`}
              onClick={() => onRemove(url)}
              className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}

        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-sm)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:bg-[var(--primary-light)]/30">
          <input type="file" className="hidden" accept="image/*" onChange={handleUpload} disabled={isUploading} />
          {isUploading ? (
            <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none text-[var(--primary-strong)]" />
          ) : (
            <>
              <Upload className="h-5 w-5 text-[var(--text-muted)]" />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Add image</span>
            </>
          )}
        </label>
      </div>
    </div>
  );
}
