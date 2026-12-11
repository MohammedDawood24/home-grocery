import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { parseBillImage, type ParsedBill } from '../lib/gemini'
import { formatINR } from '../lib/prices'
import type { Category, GroceryList, Unit } from '../lib/types'
import type { PurchaseItem } from '../lib/types-bill'
import { createNotification } from '../services/notifications'
import { addItem, watchLists } from '../services/lists'
import { savePurchase } from '../services/purchases'
import { publishCommunityPrices } from '../services/community'

type Stage = 'pick' | 'scanning' | 'review' | 'saving' | 'done'

const UNIT_MAP: Record<string, Unit> = {
  kg: 'kg', g: 'g', l: 'l', ml: 'ml', pc: 'pc', pcs: 'pc',
  packet: 'packet', pack: 'packet', dozen: 'dozen', bunch: 'bunch',
}

function toUnit(raw: string): Unit {
  return UNIT_MAP[raw.toLowerCase()] ?? 'pc'
}

function guessCategory(name: string): Category {
  const n = name.toLowerCase()
  if (/milk|curd|paneer|cheese|butter|ghee|yogurt|dahi/.test(n)) return 'Dairy'
  if (/bread|bun|cake|biscuit|rusk|pav/.test(n)) return 'Bakery'
  if (/rice|atta|flour|dal|oil|sugar|salt|maida|rava|sooji|poha/.test(n)) return 'Staples'
  if (/masala|turmeric|chili|pepper|cumin|jeera|garam|coriander|haldi/.test(n)) return 'Spices'
  if (/chips|namkeen|biscuit|chocolate|sweet|candy/.test(n)) return 'Snacks'
  if (/juice|tea|coffee|water|cola|soda|drink/.test(n)) return 'Beverages'
  if (/frozen|ice cream/.test(n)) return 'Frozen'
  if (/chicken|mutton|fish|egg|prawn|meat/.test(n)) return 'Meat & Fish'
  if (/soap|shampoo|paste|brush|cream|lotion|deo/.test(n)) return 'Personal care'
  if (/detergent|cleaner|phenyl|wipe|mop|broom/.test(n)) return 'Cleaning'
  if (/apple|banana|mango|grape|orange|papaya|guava|pomegranate|lemon|fruit/.test(n)) return 'Fruits'
  if (/onion|tomato|potato|carrot|beans|capsicum|cabbage|spinach|palak|gourd|brinjal|vegetable|sabzi/.test(n)) return 'Vegetables'
  return 'Other'
}

export function BillUpload() {
  const { home, me, canEdit } = useActiveHome()
  const navigate = useNavigate()
  const { t } = useI18n()
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const pdfRef = useRef<HTMLInputElement>(null)
  const [stage, setStage] = useState<Stage>('pick')
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [bill, setBill] = useState<ParsedBill | null>(null)
  const [lists, setLists] = useState<GroceryList[]>([])
  const [selectedListId, setSelectedListId] = useState<string>('')
  const [addToList, setAddToList] = useState(true)
  const [addedCount, setAddedCount] = useState(0)

  useEffect(() => {
    return watchLists(home.id, (l) => {
      setLists(l)
      if (!selectedListId && l.length) setSelectedListId(l[0].id)
    }, () => {})
  }, [home.id, selectedListId])

  const handleFile = useCallback(
    async (file: File) => {
      setError(null)
      const isImage = file.type.startsWith('image/')
      const isPdf = file.type === 'application/pdf'
      if (!isImage && !isPdf) {
        setError(t('selectImageOrPdf'))
        return
      }
      if (file.size > 10 * 1024 * 1024) {
        setError(t('fileUnder10MB'))
        return
      }

      const reader = new FileReader()
      reader.onload = async () => {
        const dataUrl = reader.result as string
        setPreview(isImage ? dataUrl : null)
        setStage('scanning')

        try {
          const base64 = dataUrl.split(',')[1]
          const parsed = await parseBillImage(base64, file.type)
          if (!parsed.items.length) {
            setError(t('couldNotReadItems'))
            setStage('pick')
            return
          }
          setBill(parsed)
          setStage('review')
        } catch (e) {
          setError((e as Error).message)
          setStage('pick')
        }
      }
      reader.readAsDataURL(file)
    },
    [t],
  )

  const removeItem = (idx: number) => {
    if (!bill) return
    setBill({ ...bill, items: bill.items.filter((_, i) => i !== idx) })
  }

  const updateItem = (idx: number, field: keyof PurchaseItem, value: string) => {
    if (!bill) return
    const items = [...bill.items]
    const item = { ...items[idx] }
    if (field === 'name') item.name = value
    else if (field === 'unit') item.unit = value
    else {
      const n = parseFloat(value) || 0
      ;(item as Record<string, unknown>)[field] = n
    }
    items[idx] = item
    setBill({ ...bill, items })
  }

  const handleSave = async () => {
    if (!bill || !bill.items.length) return
    setStage('saving')
    setError(null)
    try {
      const purchaseId = await savePurchase(home.id, bill, me)
      // Share prices with nearby homes; a failure here must not lose the bill.
      await publishCommunityPrices(home, me.uid, bill, purchaseId).catch((e) =>
        console.warn('Could not share prices with nearby homes', e),
      )

      if (addToList && selectedListId) {
        let count = 0
        for (const item of bill.items) {
          await addItem(home.id, selectedListId, me, {
            name: item.name,
            quantity: item.quantity,
            unit: toUnit(item.unit),
            category: guessCategory(item.name),
            note: `${formatINR(item.unitPrice)}/${item.unit} from ${bill.storeName}`,
          })
          count++
        }
        setAddedCount(count)
      }

      createNotification(home.id, 'bill_uploaded', me.uid, me.name, `${me.name} uploaded a bill from ${bill.storeName}`)
      setStage('done')
    } catch (e) {
      setError((e as Error).message)
      setStage('review')
    }
  }

  if (!canEdit) {
    return <p className="p-6 text-slate-500">{t('noPermissionBills')}</p>
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">{t('uploadBill')}</h1>

      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</p>
      )}

      {stage === 'pick' && (
        <div className="card grid gap-4 text-center">
          <p className="text-slate-600 dark:text-slate-300">
            {t('billPhotoPrompt')}
          </p>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) handleFile(f)
            }}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) handleFile(f)
            }}
          />
          <input
            ref={pdfRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) handleFile(f)
            }}
          />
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
          {preview && (
            <img src={preview} alt="Bill preview" className="mx-auto max-h-48 rounded-lg object-contain" />
          )}
        </div>
      )}

      {stage === 'scanning' && (
        <div className="card flex flex-col items-center gap-3 py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          <p className="text-slate-600 dark:text-slate-300">{t('readingBillAI')}</p>
          {preview && (
            <img src={preview} alt="Bill preview" className="mx-auto max-h-32 rounded-lg object-contain opacity-50" />
          )}
        </div>
      )}

      {stage === 'review' && bill && (
        <>
          <div className="card grid gap-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="label">{t('store')}</label>
                <input
                  className="input"
                  value={bill.storeName}
                  onChange={(e) => setBill({ ...bill, storeName: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('date')}</label>
                <input
                  type="date"
                  className="input"
                  value={bill.date}
                  onChange={(e) => setBill({ ...bill, date: e.target.value })}
                />
              </div>
            </div>
          </div>

          {lists.length > 0 && (
            <div className="card grid gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={addToList}
                  onChange={(e) => setAddToList(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span className="font-medium">{t('addItemsToList')}</span>
              </label>
              {addToList && (
                <select
                  className="input"
                  value={selectedListId}
                  onChange={(e) => setSelectedListId(e.target.value)}
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="card">
            <h2 className="mb-3 font-semibold">{t('items', { count: bill.items.length })}</h2>
            <ul className="grid gap-3">
              {bill.items.map((item, idx) => (
                <li key={idx} className="grid grid-cols-[1fr_auto] gap-2 border-b border-slate-100 pb-3 last:border-0 dark:border-slate-800">
                  <div className="grid gap-1">
                    <input
                      className="input text-sm font-medium"
                      value={item.name}
                      onChange={(e) => updateItem(idx, 'name', e.target.value)}
                    />
                    <div className="flex gap-2 text-sm">
                      <input
                        type="number"
                        className="input w-16"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                      />
                      <input
                        className="input w-16"
                        value={item.unit}
                        onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                      />
                      <span className="self-center text-slate-500">@</span>
                      <input
                        type="number"
                        className="input w-20"
                        value={item.unitPrice}
                        onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col items-end justify-between">
                    <button
                      className="text-sm text-red-500 hover:text-red-700"
                      onClick={() => removeItem(idx)}
                    >
                      ✕
                    </button>
                    <span className="font-medium">{formatINR(item.lineTotal)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 font-semibold dark:border-slate-700">
              <span>{t('total')}</span>
              <span>{formatINR(bill.total)}</span>
            </div>
          </div>

          <div className="flex gap-3">
            <button className="btn-secondary flex-1" onClick={() => { setStage('pick'); setBill(null) }}>
              {t('retake')}
            </button>
            <button className="btn-primary flex-1" onClick={handleSave}>
              {addToList && selectedListId ? t('saveAndAddToList') : t('saveToPriceBook')}
            </button>
          </div>
        </>
      )}

      {stage === 'saving' && (
        <div className="card flex items-center justify-center gap-3 py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          <span>{t('saving')}</span>
        </div>
      )}

      {stage === 'done' && (
        <div className="card grid gap-3 text-center">
          <p className="text-lg font-semibold text-brand-700 dark:text-brand-400">{t('billSaved')}</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t('billSavedDesc')}
          </p>
          {addedCount > 0 && (
            <p className="text-sm text-brand-600 dark:text-brand-400">
              {t('itemsAddedToList', { count: addedCount, list: lists.find((l) => l.id === selectedListId)?.name ?? '' })}
            </p>
          )}
          <div className="flex gap-3">
            <button className="btn-secondary flex-1" onClick={() => { setStage('pick'); setBill(null); setPreview(null); setAddedCount(0) }}>
              {t('uploadAnother')}
            </button>
            <button className="btn-primary flex-1" onClick={() => navigate('/prices')}>
              {t('viewPrices')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
