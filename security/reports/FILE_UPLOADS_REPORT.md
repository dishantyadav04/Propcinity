# FILE_UPLOADS Security Report

## Status: PASS (Fixed from HIGH)

## Findings & Fixes
- **HIGH Fixed (`app/api/admin/upload/route.ts`):** WebP magic-byte check previously checked only bytes `8..12 === 'WEBP'` without checking bytes `0..4 === 'RIFF'`; PNG checked only 4 of 8 signature bytes; `uploadToR2` lacked `try/catch`. Fixed all three and added post-read buffer size bounds.
- **MEDIUM Fixed (`app/api/admin/landmarks/import/route.ts`):** Added 2 MB CSV length cap and 500-row batch cap matching the JSON schema.
- **LOW Fixed (`lib/r2.ts`, `lib/csv.ts`):** Verified R2 URL origin matches `NEXT_PUBLIC_R2_PUBLIC_URL` before issuing `DeleteObjectCommand`; hardened CSV formula injection regex against leading whitespace + formula chars and leading newlines.
