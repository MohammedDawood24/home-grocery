import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai'
import { app, appCheckConfigured } from './firebase'

const ai = getAI(app, { backend: new GoogleAIBackend() })

const model = getGenerativeModel(ai, {
  model: 'gemini-3.8-flash',
  generationConfig: { responseMimeType: 'application/json' },
})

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

const PROMPT = `You are an OCR assistant for Indian grocery bills and invoices.
Extract the following from this bill image and return valid JSON:
{
  "storeName": "store name from the bill header",
  "date": "YYYY-MM-DD format, or empty string if not found",
  "items": [
    {
      "name": "item name",
      "quantity": 1,
      "unit": "kg, g, l, ml, pc, packet, dozen, or bunch",
      "unitPrice": 0.00,
      "lineTotal": 0.00
    }
  ],
  "total": 0.00
}
Rules:
- Use INR amounts (numbers only, no ₹ symbol).
- If quantity or unit is unclear, use 1 and "pc".
- Normalize item names to title case English.
- If the bill is not readable or not a grocery bill, return {"storeName":"","date":"","items":[],"total":0}.`

export async function parseBillImage(base64Data: string, mimeType: string): Promise<ParsedBill> {
  let result
  try {
    result = await model.generateContent([
      PROMPT,
      { type: 'inlineData' as const, inlineData: { data: base64Data, mimeType } },
    ])
  } catch (e) {
    const msg = (e as Error).message ?? ''
    if (/app check/i.test(msg)) {
      throw new Error(
        appCheckConfigured
          ? 'Bill scanning was blocked by Firebase App Check. Check that this site is allowed in your reCAPTCHA key and the key is registered in Firebase App Check.'
          : 'Bill scanning needs Firebase App Check. Add VITE_RECAPTCHA_SITE_KEY (see .env.example) and redeploy.',
      )
    }
    if (/quota|429|resource.exhausted/i.test(msg)) {
      throw new Error('Free Gemini limit reached for now. Please try again in a minute.')
    }
    throw e
  }
  const text = result.response.text()
  return JSON.parse(text) as ParsedBill
}
