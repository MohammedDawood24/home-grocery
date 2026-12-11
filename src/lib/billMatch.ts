import type { BillLineItem } from './gemini'
import { nameSimilarity } from './prices'

export interface MatchableItem {
  id: string
  name: string
  note: string
}

/**
 * Pairs list items with bill lines, one to one. Returns itemId → bill line index.
 *
 * Gemini's own pairing (BillLineItem.listItem) is trusted first, since it
 * understands brands and Indian names. The rest are paired by name
 * similarity, best pair first.
 */
export function matchBillToList(items: MatchableItem[], lines: BillLineItem[]): Map<string, number> {
  const result = new Map<string, number>()
  const usedLines = new Set<number>()
  const norm = (s: string) => s.trim().toLowerCase()

  lines.forEach((line, idx) => {
    const wanted = line.listItem ? norm(line.listItem) : ''
    if (!wanted) return
    const item = items.find((i) => !result.has(i.id) && norm(i.name) === wanted)
    if (item) {
      result.set(item.id, idx)
      usedLines.add(idx)
    }
  })

  const pairs: { itemId: string; idx: number; score: number }[] = []
  for (const item of items) {
    if (result.has(item.id)) continue
    lines.forEach((line, idx) => {
      if (usedLines.has(idx)) return
      const score = nameSimilarity(line.name, item.name, item.note)
      if (score != null) pairs.push({ itemId: item.id, idx, score })
    })
  }
  pairs.sort((a, b) => b.score - a.score)
  for (const p of pairs) {
    if (result.has(p.itemId) || usedLines.has(p.idx)) continue
    result.set(p.itemId, p.idx)
    usedLines.add(p.idx)
  }
  return result
}

/** Price per unit from a bill line, working it out from the line total if needed. */
export function lineUnitPrice(line: BillLineItem): number | null {
  if (line.unitPrice > 0) return line.unitPrice
  if (line.lineTotal > 0 && line.quantity > 0) return Math.round((line.lineTotal / line.quantity) * 100) / 100
  return null
}
