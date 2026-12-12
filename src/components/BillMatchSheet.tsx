import { useRef, useState, type ChangeEvent } from 'react'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { lineUnitPrice, matchBillToList } from '../lib/billMatch'
import { BillScanError, parseBillImage, type ParsedBill } from '../lib/gemini'
import { guessCategory, toUnit } from '../lib/parse'
import { formatINR } from '../lib/prices'
import type { Item } from '../lib/types'
import { publishCommunityPrices } from '../services/community'
import { applyBillToList, type BillPriceUpdate, type ItemInput } from '../services/lists'
import { createNotification } from '../services/notifications'
import { savePurchase } from '../services/purchases'
import { Sheet } from './Sheet'

type Stage = 'pick' | 'scanning' | 'review' | 'saving' | 'done'

interface Props {
  open: boolean
  listId: string
  listName: string
  items: Item[]
  onClose: () => void
}

/**
 * "Match a bill": scan the bill for this list, tick the items found on it and
 * store the prices paid. Unmatched items stay on the list to tick by hand.
 */
export function BillMatchSheet({ open, listId, listName, items, onClose }: Props) {
  const { home, me } = useActiveHome()
  const { t } = useI18n()
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const pdfRef = useRef<HTMLInputElement>(null)
  const [stage, setStage] = useState<Stage>('pick')
  const [error, setError] = useState<string | null>(null)
  const [bill, setBill] = useState<ParsedBill | null>(null)
  // itemId → bill line index
  const [matches, setMatches] = useState<Map<string, number>>(new Map())
  // bill line indexes to add to the list as bought
  const [extras, setExtras] = useState<Set<number>>(new Set())
  const [savePrices, setSavePrices] = useState(true)
  const [summary, setSummary] = useState<{ ticked: number; left: number } | null>(null)

  const reset = () => {
    setStage('pick')
    setError(null)
    setBill(null)
    setMatches(new Map())
    setExtras(new Set())
    setSummary(null)
  }

  const close = () => {
    if (stage === 'scanning' || stage === 'saving') return
    reset()
    onClose()
  }

  const handleFile = (file: File) => {
    setError(null)
    const isImage = file.type.startsWith('image/')
    const isPdf = file.type === 'application/pdf'
    if (!isImage && !isPdf) return setError(t('selectImageOrPdf'))
    if (file.size > 10 * 1024 * 1024) return setError(t('fileUnder10MB'))

    const reader = new FileReader()
    reader.onload = async () => {
      setStage('scanning')
      try {
        const base64 = (reader.result as string).split(',')[1]
        const names = [...new Set(items.map((i) => i.name))]
        const parsed = await parseBillImage(base64, file.type, names)
        if (!parsed.items.length) {
          setError(t('couldNotReadItems'))
          setStage('pick')
          return
        }
        setBill(parsed)
        setMatches(matchBillToList(items, parsed.items))
        setStage('review')
      } catch (e) {
        setError(e instanceof BillScanError ? t(e.key, { details: e.details ?? '' }) : (e as Error).message)
        setStage('pick')
      }
    }
    reader.readAsDataURL(file)
  }

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) handleFile(f)
  }

  const usedLines = new Set(matches.values())
  const matched = items.filter((i) => matches.has(i.id))
  const unmatched = items.filter((i) => !matches.has(i.id) && !i.checked)
  const spareLines = bill ? bill.items.map((_, idx) => idx).filter((idx) => !usedLines.has(idx)) : []

  const setMatch = (itemId: string, idx: number | null) => {
    const next = new Map(matches)
    if (idx == null) next.delete(itemId)
    else next.set(itemId, idx)
    setMatches(next)
    if (idx != null && extras.has(idx)) {
      const e = new Set(extras)
      e.delete(idx)
      setExtras(e)
    }
  }

  const setLinePrice = (idx: number, value: string) => {
    if (!bill) return
    const lines = [...bill.items]
    lines[idx] = { ...lines[idx], unitPrice: parseFloat(value) || 0 }
    setBill({ ...bill, items: lines })
  }

  const toggleExtra = (idx: number) => {
    const e = new Set(extras)
    if (e.has(idx)) e.delete(idx)
    else e.add(idx)
    setExtras(e)
  }

  const apply = async () => {
    if (!bill) return
    setStage('saving')
    setError(null)
    const store = bill.storeName.trim() || null
    try {
      const updates: BillPriceUpdate[] = matched.map((item) => {
        const line = bill.items[matches.get(item.id)!]
        const price = lineUnitPrice(line)
        return {
          itemId: item.id,
          alreadyChecked: item.checked,
          // Keep the old price when the bill line has none.
          price: price ?? item.price ?? null,
          priceUnit: price != null ? line.unit || null : (item.priceUnit ?? null),
          priceStore: price != null ? store : (item.priceStore ?? null),
        }
      })
      const added: ItemInput[] = [...extras].map((idx) => {
        const line = bill.items[idx]
        return {
          name: line.name,
          quantity: line.quantity > 0 ? line.quantity : 1,
          unit: toUnit(line.unit),
          category: guessCategory(line.name),
          note: '',
          price: lineUnitPrice(line),
          priceUnit: line.unit || null,
          priceStore: store,
        }
      })
      await applyBillToList(home.id, listId, me, updates, added)

      if (savePrices) {
        // Strip the list pairing before storing the bill.
        const clean = {
          storeName: bill.storeName,
          date: bill.date,
          total: bill.total,
          items: bill.items.map(({ name, quantity, unit, unitPrice, lineTotal }) => ({ name, quantity, unit, unitPrice, lineTotal })),
        }
        // Items are already ticked; a price book failure must not undo that.
        try {
          const purchaseId = await savePurchase(home.id, clean, me)
          await publishCommunityPrices(home, me.uid, clean, purchaseId).catch((e) =>
            console.warn('Could not share prices with nearby homes', e),
          )
        } catch (e) {
          console.warn('Could not save bill to price book', e)
        }
      }
      createNotification(
        home.id,
        'bill_uploaded',
        me.uid,
        me.name,
        `${me.name} matched a bill${store ? ` from ${store}` : ''} to "${listName}"`,
      )
      const newlyTicked = updates.filter((u) => !u.alreadyChecked).length
      setSummary({ ticked: newlyTicked + added.length, left: unmatched.length })
      setStage('done')
    } catch (e) {
      setError((e as Error).message)
      setStage('review')
    }
  }

  const priceLabel = (idx: number) => {
    const line = bill!.items[idx]
    const p = lineUnitPrice(line)
    return p != null ? `${formatINR(p)}${line.unit ? `/${line.unit}` : ''}` : '—'
  }

  return (
    <Sheet open={open} title={t('matchBillTitle', { list: listName })} onClose={close}>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</p>
      )}

      {stage === 'pick' && (
        <div className="grid gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('matchBillPrompt')}</p>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
          <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
          <input ref={pdfRef} type="file" accept="application/pdf" className="hidden" onChange={onPick} />
          <div className="flex gap-3">
            <button className="btn-primary flex-1" onClick={() => cameraRef.current?.click()}>
              {t('takePhoto')}
            </button>
            <button className="btn-secondary flex-1" onClick={() => galleryRef.current?.click()}>
              {t('chooseFromGallery')}
            </button>
          </div>
          <button className="btn-secondary w-full" onClick={() => pdfRef.current?.click()}>
            {t('uploadPdf')}
          </button>
        </div>
      )}

      {stage === 'scanning' && (
        <div className="flex flex-col items-center gap-3 py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          <p className="text-slate-600 dark:text-slate-300">{t('matchingBill')}</p>
        </div>
      )}

      {stage === 'review' && bill && (
        <div className="grid gap-5">
          <div>
            <label className="label" htmlFor="match-store">
              {t('store')}
            </label>
            <input
              id="match-store"
              className="input"
              value={bill.storeName}
              onChange={(e) => setBill({ ...bill, storeName: e.target.value })}
            />
          </div>

          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-brand-700 uppercase dark:text-brand-400">
              ✓ {t('matchedOnBill', { count: matched.length })}
            </h3>
            {matched.length === 0 && <p className="text-sm text-slate-500">{t('noMatches')}</p>}
            <ul className="grid gap-2">
              {matched.map((item) => {
                const idx = matches.get(item.id)!
                const line = bill.items[idx]
                return (
                  <li key={item.id} className="flex items-center gap-2 rounded-xl bg-brand-50 p-2 dark:bg-brand-900/20">
                    <div className="min-w-0 flex-1">
                      <span className="block break-words font-medium">{item.name}</span>
                      <span className="block break-words text-xs text-slate-500">
                        {t('onBillAs', { name: line.name })}
                        {item.checked ? ` · ${t('alreadyTicked')}` : ''}
                      </span>
                    </div>
                    <span className="text-sm text-slate-500">₹</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      className="input w-20 px-2 py-1 text-sm"
                      aria-label={t('priceFor', { name: item.name })}
                      value={line.unitPrice || ''}
                      placeholder={lineUnitPrice(line)?.toString() ?? ''}
                      onChange={(e) => setLinePrice(idx, e.target.value)}
                    />
                    <button
                      className="h-9 w-9 shrink-0 rounded-full text-slate-500"
                      aria-label={t('unmatch', { name: item.name })}
                      onClick={() => setMatch(item.id, null)}
                    >
                      ✕
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {unmatched.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-400">
                {t('notFoundOnBill', { count: unmatched.length })}
              </h3>
              <p className="mb-2 text-xs text-slate-500">{t('notFoundOnBillHint')}</p>
              <ul className="grid gap-2">
                {unmatched.map((item) => (
                  <li key={item.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 break-words">{item.name}</span>
                    {spareLines.length > 0 && (
                      <select
                        className="input w-40 px-2 py-1 text-sm"
                        aria-label={t('pickBillLine', { name: item.name })}
                        value=""
                        onChange={(e) => e.target.value !== '' && setMatch(item.id, Number(e.target.value))}
                      >
                        <option value="">{t('pickFromBill')}</option>
                        {spareLines.map((idx) => (
                          <option key={idx} value={idx}>
                            {bill.items[idx].name} ({priceLabel(idx)})
                          </option>
                        ))}
                      </select>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {spareLines.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {t('extraOnBill', { count: spareLines.length })}
              </h3>
              <p className="mb-2 text-xs text-slate-500">{t('extraOnBillHint')}</p>
              <ul className="grid gap-1">
                {spareLines.map((idx) => (
                  <li key={idx}>
                    <label className="flex items-center gap-2 py-1">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={extras.has(idx)}
                        onChange={() => toggleExtra(idx)}
                      />
                      <span className="min-w-0 flex-1 break-words">{bill.items[idx].name}</span>
                      <span className="text-sm text-slate-500">{priceLabel(idx)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={savePrices} onChange={(e) => setSavePrices(e.target.checked)} />
            {t('alsoSaveToPriceBook')}
          </label>

          <div className="flex gap-3">
            <button className="btn-secondary flex-1" onClick={reset}>
              {t('retake')}
            </button>
            <button className="btn-primary flex-1" disabled={matched.length + extras.size === 0} onClick={apply}>
              {t('markBought', { count: matched.filter((i) => !i.checked).length + extras.size })}
            </button>
          </div>
        </div>
      )}

      {stage === 'saving' && (
        <div className="flex items-center justify-center gap-3 py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          <span>{t('saving')}</span>
        </div>
      )}

      {stage === 'done' && summary && (
        <div className="grid gap-3 text-center">
          <p className="text-lg font-semibold text-brand-700 dark:text-brand-400">
            {t('billMatchedDone', { count: summary.ticked })}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {summary.left === 0 ? t('billMatchedAllBought') : t('billMatchedLeft', { count: summary.left })}
          </p>
          <button className="btn-primary" onClick={close}>
            {t('backToList')}
          </button>
        </div>
      )}
    </Sheet>
  )
}
