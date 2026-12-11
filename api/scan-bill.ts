// Vercel serverless function: reads a grocery bill (photo or PDF) with Claude
// and returns it as structured JSON. The Anthropic API key stays on the
// server (ANTHROPIC_API_KEY env var in Vercel); callers must send a valid
// Firebase ID token so only signed-in app users can spend it.
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'

const MODEL = 'claude-opus-5-5'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
type ImageType = (typeof IMAGE_TYPES)[number]

const BillSchema = z.object({
  storeName: z.string(),
  date: z.string(),
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number(),
      unit: z.string(),
      unitPrice: z.number(),
      lineTotal: z.number(),
    }),
  ),
  total: z.number(),
})

const PROMPT = `You are an OCR assistant for Indian grocery bills and invoices.
Read this bill and extract:
- storeName: the store name from the bill header
- date: the bill date in YYYY-MM-DD format, or "" if not found
- items: every purchased line item with name, quantity, unit (one of kg, g, l, ml, pc, packet, dozen, bunch), unitPrice and lineTotal
- total: the bill's grand total
Rules:
- Use INR amounts (numbers only, no ₹ symbol).
- If quantity or unit is unclear, use 1 and "pc".
- Normalize item names to title case English.
- Skip non-item lines such as taxes, discounts, round-off and payment details.
- If the bill is not readable or not a grocery bill, return storeName "", date "", an empty items list and total 0.`

const googleKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)

async function verifyFirebaseUser(request: Request): Promise<boolean> {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.VITE_FIREBASE_PROJECT_ID
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!projectId || !token) return false
  try {
    await jwtVerify(token, googleKeys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    })
    return true
  } catch {
    return false
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) {
    return json(500, { error: 'Bill scanning is not set up: ANTHROPIC_API_KEY is missing on the server.' })
  }
  if (!(await verifyFirebaseUser(request))) {
    return json(401, { error: 'Please sign in again to scan bills.' })
  }

  let data: string, mimeType: string
  try {
    ;({ data, mimeType } = (await request.json()) as { data: string; mimeType: string })
  } catch {
    return json(400, { error: 'Invalid request body.' })
  }
  if (typeof data !== 'string' || !data) return json(400, { error: 'No file data received.' })

  let fileBlock: Anthropic.Beta.BetaContentBlockParam
  if (mimeType === 'application/pdf') {
    fileBlock = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
  } else if ((IMAGE_TYPES as readonly string[]).includes(mimeType)) {
    fileBlock = { type: 'image', source: { type: 'base64', media_type: mimeType as ImageType, data } }
  } else {
    return json(400, { error: 'Please upload a JPEG, PNG, WebP image or a PDF.' })
  }

  const client = new Anthropic()
  try {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(BillSchema) },
      messages: [{ role: 'user', content: [fileBlock, { type: 'text', text: PROMPT }] }],
    })
    if (response.stop_reason === 'refusal' || !response.parsed_output) {
      return json(422, { error: 'Could not read this bill. Try a clearer photo.' })
    }
    return json(200, response.parsed_output)
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return json(500, { error: 'The Anthropic API key on the server is invalid.' })
    }
    if (e instanceof Anthropic.RateLimitError) {
      return json(429, { error: 'Too many scans right now. Please try again in a minute.' })
    }
    if (e instanceof Anthropic.APIError) {
      return json(502, { error: `AI service error (${e.status}): ${e.message}` })
    }
    return json(500, { error: (e as Error).message })
  }
}
