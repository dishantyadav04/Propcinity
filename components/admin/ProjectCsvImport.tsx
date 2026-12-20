'use client'

import { useMemo, useRef, useState } from 'react'
import { Download, FileUp, TriangleAlert, Upload } from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/admin/ui/Modal'
import { adminFetch } from '@/lib/admin-fetch'
import {
  PROJECT_IMPORT_COLUMNS,
  PROJECT_IMPORT_TEMPLATE,
  parseProjectImportRows,
} from '@/lib/project-import'

const MAX_FILE_BYTES = 2_000_000

function downloadTemplate() {
  const blob = new Blob([PROJECT_IMPORT_TEMPLATE], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'project-import-template.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export default function ProjectCsvImport({ onImported }: { onImported: () => void }) {
  const [open, setOpen] = useState(false)
  const [fileName, setFileName] = useState('')
  const [csv, setCsv] = useState('')
  const [fileError, setFileError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const parsed = useMemo(() => {
    if (!csv) return null
    try {
      return parseProjectImportRows(csv)
    } catch {
      return { rows: [], headerErrors: ['Could not read this file.'] }
    }
  }, [csv])

  const validRows = parsed?.rows.filter((row) => row.errors.length === 0) ?? []
  const invalidRows = parsed?.rows.filter((row) => row.errors.length > 0) ?? []

  const reset = () => {
    setFileName('')
    setCsv('')
    setFileError('')
    if (inputRef.current) inputRef.current.value = ''
  }

  const close = () => {
    if (submitting) return
    setOpen(false)
    reset()
  }

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setFileError('')
    if (file.size > MAX_FILE_BYTES) {
      setFileError('This file is larger than 2 MB. Split it into smaller files.')
      return
    }
    setFileName(file.name)
    setCsv(await file.text())
  }

  const handleImport = async () => {
    if (validRows.length === 0) return
    setSubmitting(true)
    try {
      const res = await adminFetch('/api/admin/projects/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Import failed')
        return
      }
      const failed = Number(data.failed || 0) + Number(data.invalid?.length || 0)
      toast.success(
        `Imported ${data.created} project${data.created === 1 ? '' : 's'}${failed ? `, ${failed} skipped` : ''}`
      )
      setOpen(false)
      reset()
      onImported()
    } catch {
      toast.error('Import failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold leading-none text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] sm:w-auto"
      >
        <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Import CSV</span>
      </button>

      <Modal
        open={open}
        onClose={close}
        title="Import projects from CSV"
        description={`Up to 200 projects per file. Required column: name. Optional: ${PROJECT_IMPORT_COLUMNS.filter((c) => c !== 'name').join(', ')}.`}
        className="sm:max-w-2xl"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={close}
              disabled={submitting}
              className="h-10 rounded-[var(--radius)] border border-[var(--border)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={submitting || validRows.length === 0}
              className="h-10 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {submitting
                ? 'Importing…'
                : `Import ${validRows.length} project${validRows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]">
              <FileUp className="h-4 w-4" aria-hidden="true" />
              Choose CSV
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFile}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius)] px-3 text-sm font-bold text-[var(--primary)] hover:bg-[var(--primary-light)]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download template
            </button>
          </div>

          {fileName && <p className="text-xs text-[var(--text-muted)]">Selected: {fileName}</p>}
          {fileError && <p className="text-sm font-semibold text-[var(--danger)]">{fileError}</p>}

          {parsed?.headerErrors.length ? (
            <div className="rounded-[var(--radius-xs)] border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {parsed.headerErrors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </div>
          ) : null}

          {parsed && !parsed.headerErrors.length && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {validRows.length} ready · {invalidRows.length} with errors
              </p>

              <div className="max-h-64 overflow-auto rounded-[var(--radius-xs)] border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--surface-raised)]">
                    <tr>
                      <th className="px-3 py-2 font-bold text-[var(--text-muted)]">Line</th>
                      <th className="px-3 py-2 font-bold text-[var(--text-muted)]">Name</th>
                      <th className="px-3 py-2 font-bold text-[var(--text-muted)]">Slug</th>
                      <th className="px-3 py-2 font-bold text-[var(--text-muted)]">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {parsed.rows.slice(0, 25).map((row) => (
                      <tr key={row.line}>
                        <td className="px-3 py-2 text-[var(--text-muted)]">{row.line}</td>
                        <td className="px-3 py-2 font-semibold text-[var(--text-primary)]">{row.name}</td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">
                          {String(row.payload.slug ?? '')}
                        </td>
                        <td className="px-3 py-2">
                          {row.errors.length === 0 ? (
                            <span className="font-bold text-green-700">Ready</span>
                          ) : (
                            <span className="inline-flex items-start gap-1 font-semibold text-red-700">
                              <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{row.errors.slice(0, 2).join(' ')}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsed.rows.length > 25 && (
                <p className="text-xs text-[var(--text-muted)]">
                  Showing the first 25 of {parsed.rows.length} rows.
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
