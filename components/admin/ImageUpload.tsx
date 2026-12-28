'use client';

import { useState } from "react";
import { Upload, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { adminFetch } from '@/lib/admin-fetch';
import { formatBytes, prepareImageForUpload } from '@/lib/image-to-webp';

interface ImageUploadProps {
  onUpload: (url: string) => void;
  value?: string[];
  onRemove: (url: string) => void;
  /** Used to build descriptive alt text, e.g. "Project Gallery". Defaults to "Uploaded image". */
  label?: string;
}

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export default function ImageUpload({ onUpload, value = [], onRemove, label = 'Uploaded image' }: ImageUploadProps) {
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      for (const rawFile of files) {
        if (rawFile.size > MAX_INPUT_BYTES) {
          toast.error(`${rawFile.name}: source image must be under 25 MB`);
          continue;
        }

        const prepared = await prepareImageForUpload(rawFile, { maxUploadBytes: MAX_UPLOAD_BYTES });
        if (prepared.file.size > MAX_UPLOAD_BYTES) {
          toast.error(`${rawFile.name}: converted WebP is still over 5 MB`);
          continue;
        }

        const formData = new FormData();
        formData.append('file', prepared.file);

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
        if (prepared.wasConverted) {
          toast.success(
            `Uploaded as WebP (${formatBytes(prepared.originalSize)} -> ${formatBytes(prepared.convertedSize)})`
          );
        } else {
          toast.success("Image uploaded successfully");
        }
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Upload failed. Check console for details.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {value.map((url, index) => (
          <div key={url} className="group relative aspect-square overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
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

        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] px-2 text-center transition-colors duration-150 hover:border-[var(--primary-strong)] hover:bg-[var(--primary-light)]/30">
          <input
            type="file"
            multiple
            className="hidden"
            accept="image/*,.avif,.bmp,.gif,.jfif,.jpeg,.jpg,.png,.svg,.tif,.tiff,.webp"
            onChange={handleUpload}
            disabled={isUploading}
          />
          {isUploading ? (
            <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none text-[var(--primary-strong)]" />
          ) : (
            <>
              <Upload className="h-5 w-5 text-[var(--text-muted)]" />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Add image</span>
              <span className="text-[10px] text-[var(--text-muted)]">Auto-converts to WebP</span>
            </>
          )}
        </label>
      </div>
    </div>
  );
}
