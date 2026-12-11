import { getAI, getGenerativeModel, GoogleAIBackend, type GenerativeModel } from 'firebase/ai'
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { app, appCheckConfigured } from './firebase'
import en from '../i18n/en'

function makeModel(firebaseApp: FirebaseApp): GenerativeModel {
  const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() })
  return getGenerativeModel(ai, {
    model: 'gemini-3.8-flash',
    generationConfig: { responseMimeType: 'application/json' },
  })
}

const model = makeModel(app)

// Fallback for when App Check can't produce a valid token (for example the
// reCAPTCHA key isn't fully set up yet). A second Firebase app instance without
// App Check sends no token at all, which Firebase accepts while App Check for
// Firebase AI Logic is in "Monitoring" mode. Once enforcement is on, this
// fallback is rejected too and the real App Check error is shown.
let fallbackModel: GenerativeModel | null = null
function getFallbackModel(): GenerativeModel {
  if (!fallbackModel) {
    const name = 'ai-no-appcheck'
    const fallbackApp = getApps().find((a) => a.name === name) ?? initializeApp(app.options, name)
    fallbackModel = makeModel(fallbackApp)
  }
  return fallbackModel
}

/**
 * A bill-scanning error the UI can show in the user's language: `key` is a
 * translation key and `details` is the raw Firebase message, if any.
 */
export class BillScanError extends Error {
  key: 'appCheckBlocked' | 'appCheckMissing' | 'geminiQuotaReached'
  details?: string

  constructor(key: BillScanError['key'], details?: string) {
    super(en[key].replace('{details}', details ?? ''))
    this.name = 'BillScanError'
    this.key = key
    this.details = details
  }
}

const isAppCheckError = (e: unknown) => /app.?check/i.test((e as Error)?.message ?? '')

export interface BillLineItem {
  name: string
  quantity: number
  unit: string
  unitPrice: number
  lineTotal: number
  /** Only when list items were given: the list item this line is, or "". */
  listItem?: string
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

/** Extra instructions that ask Gemini to tie each bill line to a list item. */
function listPrompt(listItems: string[]) {
  return `
The shopper bought these shopping list items (JSON array): ${JSON.stringify(listItems)}
For every bill line also return "listItem": the exact string from that array for the same product, or "" if none.
Match across brands, abbreviations, pack sizes and Indian names (for example "AMUL TAAZA 500ML" is "Milk", "Tamatar" is "Tomato").
Use each list item for at most one bill line, and only when you are confident.`
}

/**
 * Reads a bill with Gemini. With listItems, each bill line also names the
 * list item it matches (see BillLineItem.listItem).
 */
export async function parseBillImage(base64Data: string, mimeType: string, listItems?: string[]): Promise<ParsedBill> {
  const request = [
    listItems?.length ? PROMPT + listPrompt(listItems) : PROMPT,
    { type: 'inlineData' as const, inlineData: { data: base64Data, mimeType } },
  ]
  let result
  try {
    try {
      result = await model.generateContent(request)
    } catch (e) {
      if (!isAppCheckError(e)) throw e
      console.warn('App Check failed, retrying without it:', e)
      result = await getFallbackModel().generateContent(request)
    }
  } catch (e) {
    const msg = (e as Error).message ?? ''
    if (isAppCheckError(e)) {
      throw new BillScanError(appCheckConfigured ? 'appCheckBlocked' : 'appCheckMissing', msg)
    }
    if (/quota|429|resource.exhausted/i.test(msg)) {
      throw new BillScanError('geminiQuotaReached')
    }
    throw e
  }
  const text = result.response.text()
  const bill = JSON.parse(text) as ParsedBill
  return { ...bill, items: Array.isArray(bill.items) ? bill.items : [] }
}
