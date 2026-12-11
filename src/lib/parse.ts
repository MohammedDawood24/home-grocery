import { CATEGORIES, UNITS, type Category, type Unit } from './types'

const UNIT_ALIASES: Record<string, Unit> = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg',
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g',
  l: 'l', lt: 'l', ltr: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l',
  ml: 'ml',
  pc: 'pc', pcs: 'pc', piece: 'pc', pieces: 'pc', nos: 'pc',
  packet: 'packet', packets: 'packet', pkt: 'packet', pack: 'packet', packs: 'packet',
  dozen: 'dozen', dz: 'dozen',
  bunch: 'bunch', bunches: 'bunch',
}

/** A unit as printed on a bill ("Kgs", "PCS", "Ltr") as one of ours; "pc" when unknown. */
export function toUnit(raw: string | null | undefined): Unit {
  return UNIT_ALIASES[(raw ?? '').trim().toLowerCase().replace(/\.$/, '')] ?? 'pc'
}

export interface ParsedItem {
  name: string
  quantity: number
  unit: Unit
}

/**
 * Understands quick-add text like "2 kg onion", "milk 1l", "6 eggs" or "atta".
 * Returns null when there is no item name.
 */
export function parseQuickAdd(input: string): ParsedItem | null {
  let text = input.trim().replace(/\s+/g, ' ')
  if (!text) return null

  let quantity = 1
  let unit: Unit = 'pc'

  const qtyUnit = /(\d+(?:\.\d+)?)\s*([a-z]+)?/i
  const lead = new RegExp(`^${qtyUnit.source}\\b\\s*`, 'i')
  const trail = new RegExp(`\\s*\\b${qtyUnit.source}$`, 'i')

  const match = text.match(lead) ?? text.match(trail)
  if (match) {
    const maybeUnit = match[2]?.toLowerCase()
    const knownUnit = maybeUnit ? UNIT_ALIASES[maybeUnit] : undefined
    // "6 eggs": the word after the number is the item, not a unit.
    if (!maybeUnit || knownUnit) {
      quantity = Number(match[1])
      if (knownUnit) unit = knownUnit
      text = text.replace(match[0], '').trim()
    } else if (match.index === 0) {
      quantity = Number(match[1])
      text = text.slice(match[1].length).trim()
    }
  }

  if (!text) return null
  return { name: text.charAt(0).toUpperCase() + text.slice(1), quantity, unit }
}

const CATEGORY_KEYWORDS: Array<[Category, string[]]> = [
  ['Vegetables', ['onion', 'potato', 'tomato', 'aloo', 'pyaz', 'tamatar', 'carrot', 'beans', 'cabbage', 'cauliflower', 'gobi', 'spinach', 'palak', 'methi', 'coriander', 'dhania', 'chilli', 'mirch', 'ginger', 'garlic', 'lemon', 'cucumber', 'brinjal', 'okra', 'bhindi', 'capsicum', 'peas', 'mint', 'pudina', 'curry leaves']],
  ['Fruits', ['apple', 'banana', 'mango', 'orange', 'grapes', 'papaya', 'watermelon', 'pomegranate', 'guava', 'pear', 'kiwi']],
  ['Dairy', ['milk', 'curd', 'dahi', 'paneer', 'butter', 'cheese', 'ghee', 'cream', 'yogurt', 'buttermilk', 'egg']],
  ['Bakery', ['bread', 'pav', 'bun', 'cake', 'rusk', 'toast']],
  ['Staples', ['rice', 'atta', 'flour', 'maida', 'dal', 'daal', 'sugar', 'salt', 'oil', 'besan', 'rava', 'sooji', 'poha', 'chana', 'rajma', 'moong', 'toor', 'urad', 'masoor', 'jaggery', 'gur']],
  ['Spices', ['jeera', 'cumin', 'haldi', 'turmeric', 'masala', 'pepper', 'cardamom', 'elaichi', 'clove', 'cinnamon', 'mustard', 'rai', 'hing']],
  ['Snacks', ['biscuit', 'chips', 'namkeen', 'chocolate', 'cookies', 'noodles', 'maggi']],
  ['Beverages', ['tea', 'chai', 'coffee', 'juice', 'soda', 'water']],
  ['Frozen', ['frozen', 'ice cream']],
  ['Meat & Fish', ['chicken', 'mutton', 'fish', 'prawn', 'meat']],
  ['Personal care', ['soap', 'shampoo', 'toothpaste', 'toothbrush', 'lotion', 'razor', 'deodorant', 'sanitary']],
  ['Cleaning', ['detergent', 'surf', 'vim', 'harpic', 'lizol', 'phenyl', 'broom', 'mop', 'dishwash', 'bleach', 'tissue']],
]

export function guessCategory(name: string): Category {
  const lower = name.toLowerCase()
  for (const [category, words] of CATEGORY_KEYWORDS) {
    if (words.some((w) => lower.includes(w))) return category
  }
  return 'Other'
}

export function isUnit(value: string): value is Unit {
  return (UNITS as readonly string[]).includes(value)
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value)
}
