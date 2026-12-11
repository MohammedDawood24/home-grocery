import { auth } from './firebase'

export interface BillLineItem {
  name: string
  quantity: number
  unit: string
  unitPrice: number
  lineTotal: number
}

export interface ParsedBill {
  storeName: string
  date: string
  items: BillLineItem[]
  total: number
}

// Vercel rejects request bodies over 4.5 MB, and base64 adds about a third.
const MAX_PDF_BYTES = 3 * 1024 * 1024
const MAX_IMAGE_SIDE = 2000

function readAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// Phone photos are often 5-10 MB. Downscale to a size that is still sharp
// enough to read and re-encode as JPEG so the upload stays small.
async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process image'))), 'image/jpeg', 0.85),
  )
}

/** Sends a bill photo or PDF to /api/scan-bill, which reads it with Claude. */
export async function scanBill(file: File): Promise<ParsedBill> {
  let data: string
  let mimeType: string
  if (file.type === 'application/pdf') {
    if (file.size > MAX_PDF_BYTES) throw new Error('PDF is too large. Please use a PDF under 3 MB.')
    data = await readAsBase64(file)
    mimeType = file.type
  } else {
    data = await readAsBase64(await compressImage(file))
    mimeType = 'image/jpeg'
  }

  const user = auth.currentUser
  if (!user) throw new Error('Please sign in to scan bills.')
  const token = await user.getIdToken()

  const res = await fetch('/api/scan-bill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ data, mimeType }),
  })
  const body = (await res.json().catch(() => null)) as (ParsedBill & { error?: string }) | null
  if (!res.ok || !body) throw new Error(body?.error ?? `Bill scan failed (${res.status})`)
  return body
}
