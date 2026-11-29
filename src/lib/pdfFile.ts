/** Client-side PDF checks (UX only — the bucket and database enforce the same rules). */

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
export const PDF_MIME = 'application/pdf'

/** Returns an error message, or null when the file looks like an acceptable PDF. */
export async function validatePdfFile(file: File): Promise<string | null> {
  if (!/\.pdf$/i.test(file.name)) return 'Only .pdf files are allowed.'
  if (file.type && file.type !== PDF_MIME) return 'This file is not a PDF.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_UPLOAD_BYTES) return 'File is too large. Maximum size is 20 MB.'
  // Real PDFs start with "%PDF-".
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  const magic = String.fromCharCode(...head)
  if (magic !== '%PDF-') return 'This file does not look like a valid PDF.'
  return null
}

/** Lowercase hex SHA-256 of the file contents (used to block duplicate uploads). */
export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
