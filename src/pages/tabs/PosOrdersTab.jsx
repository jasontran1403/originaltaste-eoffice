import { useState, useEffect, useCallback } from 'react'
import DateRangePicker from '../../components/DateRangePicker'
import InvoiceDetailBadge from '../../components/InvoiceDetailBadge'
import Pagination from '../../components/Pagination'
import InvoiceModal from '../../components/InvoiceModal'
import PosStoreInvoiceModal from '../../components/PosStoreInvoiceModal'
import IssuePoolButton from '../../components/IssuePoolButton'
import PosOrderDetailModal from '../../components/PosOrderDetailModal'
import InvoicePreviewModal from '../../components/InvoicePreviewModal'
import SendInvoiceMail from '../../components/SendInvoiceMail'
import { getInvoiceOrders, getStores, exportPosOrders, deleteSyncedOrder } from '../../services/api'
import { fmtCurrency, fmtDateTime, todayVN, labelPayment, labelOrderSource, orderSourceBadge } from '../../utils/format'

const PAGE_SIZE = 50

const POS_ALLOWED_STORE_IDS = [9]
const POS_DEFAULT_STORE_ID  = '9'

const isIssued     = o => o.eInvoiceStatus === 'ISSUED' || !!o.eInvoiceNo
const isGiftIssued = o => o.giftEInvoiceStatus === 'ISSUED' || !!o.giftEInvoiceNo
const canMail      = o => isIssued(o) && !!o.invoiceDetail?.taxCode

function rowCls(o) {
  if (isIssued(o)) return 'bg-emerald-50 dark:bg-emerald-900/30'
  if (o.invoiceSubmitted) return 'bg-orange-50 dark:bg-orange-900/30'
  if (o.invoiceDeadlineExpired) return 'bg-yellow-50 dark:bg-yellow-900/30'
  return ''
}

function buyerLabel(o) {
  if (o.invoiceSubmitted) {
    const d = o.invoiceDetail || {}
    if (d.taxCode) return d.companyName || 'Khách doanh nghiệp'
    return d.companyName || o.customerName || 'Bán cho người tiêu dùng'
  }
  return 'Bán cho người tiêu dùng'
}

function SourceBadge({ o }) {
  if (!o.orderSource) return null
  return (
    <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold ${orderSourceBadge(o.orderSource)}`}>
      {labelOrderSource(o.orderSource)}
    </span>
  )
}

export default function PosOrdersTab({ pageState, showToast }) {
  const { get, getNum, patch } = pageState
  const today = todayVN()

  const fromDate = get('posFrom', today)
  const toDate   = get('posTo', today)
  const page     = getNum('posPage', 0)
  const storeId  = get('posStore', POS_DEFAULT_STORE_ID)

  const [orders, setOrders] = useState([])
  const [meta, setMeta] = useState({ total: 0, pages: 0 })
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(false)
  const [modal, setModal] = useState(null)
  const [storeModal, setStoreModal] = useState(null)
  const [detailOrder, setDetailOrder] = useState(null)
  const [preview, setPreview] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [exporting, setExporting] = useState(false)
  // 2026-12-30 (Phase #4) — xóa đơn đã đồng bộ
  const [deleteModal, setDeleteModal] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!get('posStore', '')) patch({ posStore: POS_DEFAULT_STORE_ID })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    getStores()
      .then(r => {
        const all = r.data?.data || []
        setStores(all.filter(s => POS_ALLOWED_STORE_IDS.includes(Number(s.id))))
      })
      .catch(() => setStores([]))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await getInvoiceOrders(null, page, PAGE_SIZE, fromDate, toDate, storeId || undefined)
      const d = r.data?.data
      setOrders(d?.content || [])
      setMeta({ total: d?.totalElements || 0, pages: d?.totalPages || 0 })
    } catch (e) {
      showToast('Lỗi tải dữ liệu: ' + e.message, false)
    } finally {
      setLoading(false)
    }
  }, [fromDate, toDate, page, storeId, refreshKey])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load() }, [load])

  const handleRangeChange = (f, t) => patch({ posFrom: f, posTo: t, posPage: 0 })
  const handleStoreChange = e => patch({ posStore: e.target.value, posPage: 0 })

  const storeLabel = stores.find(s => String(s.id) === String(storeId))?.name || `#${storeId}`

  const onIssued = invoiceNo => { showToast(`✅ Phát hành OK — ${invoiceNo}`); setRefreshKey(k => k + 1) }

  // 2026-12-30 (Phase #4) — Xóa đơn đã đồng bộ (chỉ POS).
  // Đã phát hành → báo toast ngay, không mở modal. Chưa phát hành / đang chờ
  // queue → mở confirm modal, xác nhận thì gọi BE (BE cũng tự chặn nếu đã HĐ).
  const handleDeleteClick = o => {
    if (isIssued(o)) {
      showToast('❌ Đơn đã phát hành hóa đơn — không thể xóa', false)
      return
    }
    setDeleteModal(o)
  }

  const confirmDelete = async () => {
    const o = deleteModal
    if (!o) return
    setDeleting(true)
    try {
      const res = await deleteSyncedOrder(o.orderCode)
      const env = res?.data
      if (env && typeof env.code === 'number' && !(env.code >= 900 && env.code < 1000)) {
        throw new Error(env.message || 'Xóa thất bại')
      }
      const n = env?.data?.removedFromQueue || 0
      showToast(`🗑️ Đã xóa đơn ${o.orderCode}${n > 0 ? ` (bỏ ${n} khỏi hàng đợi)` : ''}`)
      setDeleteModal(null)
      setRefreshKey(k => k + 1)
    } catch (e) {
      showToast('Lỗi xóa đơn: ' + (e.response?.data?.message || e.message), false)
    } finally {
      setDeleting(false)
    }
  }

  const handleExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const res = await exportPosOrders(fromDate, toDate, storeId || undefined)
      const blob = res.data
      if (!blob || blob.size === 0) throw new Error('Server trả về file rỗng')

      const type = (blob.type || '').toLowerCase()
      if (type.includes('json') || type.includes('text')) {
        const text = await blob.text()
        let msg = text
        try { msg = JSON.parse(text).message || text } catch { msg = text }
        throw new Error(msg || 'Xuất báo cáo thất bại')
      }

      const suffix = fromDate === toDate ? fromDate : `${fromDate}_${toDate}`
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `bao-cao-don-hang-pos_${suffix}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)

      showToast('✅ Đã tải báo cáo Excel')
    } catch (e) {
      let msg = e.message
      const data = e?.response?.data
      if (data instanceof Blob) {
        try { msg = (await data.text()) || msg } catch { msg = e.message }
      }
      showToast('Lỗi xuất báo cáo: ' + msg, false)
    } finally {
      setExporting(false)
    }
  }

  const Actions = ({ o }) => (
    <div className="flex flex-col gap-1.5">
      {isIssued(o) ? (
        <>
          <button
            onClick={() => {
              if (!o.eInvoiceNo) { showToast('❌ Đơn chưa có số hóa đơn', false); return }
              setPreview({ no: o.eInvoiceNo, title: `Hóa đơn ${o.orderCode}` })
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg
              bg-emerald-600 text-white hover:bg-emerald-500 active:scale-95 transition shadow-sm">
            <span>📄</span> Xem hóa đơn
            {o.eInvoiceNo && (
              <span className="px-1.5 py-0.5 rounded bg-white/20 font-mono tracking-wide">{o.eInvoiceNo}</span>
            )}
          </button>
          {o.eInvoiceIssuedDate && (
            <p className="text-[11px] text-gray-500 dark:text-gray-400 px-1">Phát hành lúc: {fmtDateTime(o.eInvoiceIssuedDate)}</p>
          )}
          <SendInvoiceMail
            order={o}
            canSend={canMail(o)}
            defaultEmail={o.invoiceDetail?.email || ''}
            showToast={showToast}
          />
        </>
      ) : (
        <>
          {o.status === 'COMPLETED' && (
            <button onClick={() => setStoreModal(o)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition-colors text-left"
              title="Phát hành HĐ, chọn cửa hàng tương ứng (Nghị định 68)">
              🏪 Chọn cửa hàng
            </button>
          )}
        </>
      )}

      {o.hasGiftItems && (
        <div className="mt-1 pt-1.5 border-t border-dashed border-amber-200">
          {isGiftIssued(o) ? (
            <>
              <button
                onClick={() => {
                  if (!o.giftEInvoiceNo) { showToast('❌ Chưa có số HĐ tặng', false); return }
                  setPreview({ no: o.giftEInvoiceNo, title: `HĐ tặng ${o.orderCode}` })
                }}
                className="w-full px-2.5 py-1.5 text-xs font-medium rounded-md bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors flex items-center gap-1 text-left">
                🎁 Xem HĐ tặng
                {o.giftEInvoiceNo && <span className="text-amber-500 font-mono">{o.giftEInvoiceNo}</span>}
              </button>
              {o.giftEInvoiceIssuedDate && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 px-1 mt-0.5">Phát hành lúc: {fmtDateTime(o.giftEInvoiceIssuedDate)}</p>
              )}
            </>
          ) : isIssued(o) ? (
            <>
              <button onClick={() => setModal({ ...o, _giftMode: true })}
                className="w-full px-2.5 py-1.5 text-xs font-medium rounded-md bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors text-left">
                👁 Xem trước HĐ tặng
              </button>
              <button onClick={() => setModal({ ...o, _giftMode: true })}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors text-left">
                🎁 Phát hành HĐ tặng
              </button>
            </>
          ) : (
            <div className="text-[10px] text-amber-600 bg-amber-50 rounded px-2 py-1 leading-tight">
              🎁 Có hàng tặng — phát hành HĐ chính trước
            </div>
          )}
        </div>
      )}

      {/* 2026-12-30 (Phase #4) — Xóa đơn đã đồng bộ. Đã phát hành → bấm báo toast. */}
      <button
        onClick={() => handleDeleteClick(o)}
        title={isIssued(o)
          ? 'Đơn đã phát hành hóa đơn — không thể xóa'
          : 'Xóa đơn đã đồng bộ (gỡ khỏi hàng đợi nếu đang chờ)'}
        className={`mt-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-left transition-colors
          ${isIssued(o)
            ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed'
            : 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 hover:bg-red-100'}`}>
        🗑️ Xóa đơn
      </button>
    </div>
  )

  const OrderCodeButton = ({ o }) => (
    <button onClick={() => setDetailOrder(o)}
      className="font-semibold text-gray-900 dark:text-gray-100 hover:text-blue-600 hover:underline text-left">
      {o.orderCode}
    </button>
  )

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Đơn hàng POS</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {meta.total} đơn · {storeLabel} · {fromDate === toDate ? fromDate : `${fromDate} → ${toDate}`}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <select
            value={storeId}
            onChange={handleStoreChange}
            className="px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:border-blue-400 transition-colors shadow-sm outline-none focus:border-blue-500">
            {stores.map(s => (
              <option key={s.id} value={s.id}>🏪 {s.name}</option>
            ))}
          </select>

          {/* 2026-12-30 (Phase #3) — hàng đợi phát hành dùng chung POS + sỉ/lẻ */}
          <IssuePoolButton showToast={showToast} />

          <DateRangePicker fromDate={fromDate} toDate={toDate} onChange={handleRangeChange} />

          <button
            onClick={handleExport}
            disabled={exporting || loading}
            title="Xuất báo cáo đơn hàng + nguyên liệu (.xlsx)"
            className="btn-primary bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800">
            {exporting ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                <path className="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-9-4l4 4m0 0l4-4m-4 4V4" />
              </svg>
            )}
            <span className="hidden sm:inline">{exporting ? 'Đang xuất...' : 'Export'}</span>
          </button>

          <button onClick={() => setRefreshKey(k => k + 1)} className="btn-secondary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>
      </div>

      <div className="hidden sm:flex flex-wrap gap-4 mb-3 text-xs text-gray-500 dark:text-gray-400 shrink-0">
        {[
          { cls: 'bg-emerald-100 border-emerald-300', lbl: 'Đã xuất hóa đơn' },
          { cls: 'bg-orange-100 border-orange-300',   lbl: 'Có thông tin xuất HĐ' },
          { cls: 'bg-yellow-100 border-yellow-300',   lbl: 'Hết hạn nhập (12h)' },
          { cls: 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700',          lbl: 'Bình thường' },
        ].map(({ cls, lbl }) => (
          <div key={lbl} className="flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded border ${cls} shrink-0`} />
            {lbl}
          </div>
        ))}
      </div>

      <div className="card flex-1 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-gray-400 dark:text-gray-500">
            <div className="text-4xl mb-3 animate-pulse">⏳</div>
            <p>Đang tải dữ liệu...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-20 text-center text-gray-400 dark:text-gray-500">
            <div className="text-5xl mb-4">📭</div>
            <p className="font-medium">Không có đơn hàng nào</p>
            <p className="text-sm mt-1 text-gray-300">Thử chọn cửa hàng hoặc khoảng thời gian khác</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                    {['Mã đơn', 'Khách hàng', 'Thông tin HĐ', 'Tiền hàng', 'VAT',
                      'Thành tiền', 'Thời gian đồng bộ', 'Hành động'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {orders.map(o => (
                    <tr key={o.id} className={`transition-colors hover:brightness-95 ${rowCls(o)}`}>
                      <td className="px-4 py-3 min-w-[140px]">
                        <OrderCodeButton o={o} />
                        {o.appOrderCode && <p className="text-xs text-gray-400 dark:text-gray-500">{o.appOrderCode}</p>}
                        {o.hasGiftItems && (
                          <div className="mt-1">
                            <span className="badge text-xs bg-amber-100 text-amber-700" title="Đơn có sản phẩm giảm 100% — cần phát hành thêm HĐ tặng">
                              🎁 Có HĐ tặng
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[130px]">
                        <p className="text-gray-800 dark:text-gray-100 font-medium">{buyerLabel(o)}</p>
                        {o.customerPhone && <p className="text-xs text-gray-400 dark:text-gray-500">{o.customerPhone}</p>}
                        <div className="mt-1"><SourceBadge o={o} /></div>
                      </td>
                      <td className="px-4 py-3">
                        <InvoiceDetailBadge o={o} issued={isIssued(o)} />
                        {o.invoiceDeadlineExpired && !o.eInvoiceStatus && (
                          <p className="text-xs text-amber-600 mt-1">⏰ Hết hạn</p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-gray-800 dark:text-gray-100">{fmtCurrency(o.totalAmount)}</p>
                        {o.discountAmount > 0 && (
                          <p className="text-xs text-red-500">- {fmtCurrency(o.discountAmount)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-gray-700 dark:text-gray-200">{fmtCurrency(o.totalVatAmount)}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-gray-900 dark:text-gray-100">{fmtCurrency(o.finalAmount)}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500">{labelPayment(o.paymentMethod)}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-gray-700 dark:text-gray-200 text-xs">{fmtDateTime(o.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3 min-w-[160px]">
                        <Actions o={o} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              {orders.map(o => (
                <div key={o.id} className={`rounded-xl border border-gray-100 dark:border-gray-700 p-3 ${rowCls(o)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <OrderCodeButton o={o} />
                      {o.appOrderCode && <p className="text-xs text-gray-400 dark:text-gray-500">{o.appOrderCode}</p>}
                    </div>
                    <SourceBadge o={o} />
                  </div>

                  <p className="text-sm text-gray-800 dark:text-gray-100 font-medium mt-1.5">{buyerLabel(o)}</p>
                  {o.customerPhone && <p className="text-xs text-gray-400 dark:text-gray-500">{o.customerPhone}</p>}

                  <div className="grid grid-cols-3 gap-2 mt-2 text-center">
                    <div className="rounded-lg bg-gray-50 dark:bg-gray-900 py-1.5">
                      <p className="text-[10px] text-gray-400 dark:text-gray-500">Tiền hàng</p>
                      <p className="text-xs font-semibold text-gray-800 dark:text-gray-100">{fmtCurrency(o.totalAmount)}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 dark:bg-gray-900 py-1.5">
                      <p className="text-[10px] text-gray-400 dark:text-gray-500">VAT</p>
                      <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{fmtCurrency(o.totalVatAmount)}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 dark:bg-gray-900 py-1.5">
                      <p className="text-[10px] text-gray-400 dark:text-gray-500">Thành tiền</p>
                      <p className="text-xs font-bold text-gray-900 dark:text-gray-100">{fmtCurrency(o.finalAmount)}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2 text-xs">
                    <div className="flex items-center gap-2">
                      <InvoiceDetailBadge o={o} issued={isIssued(o)} />
                      <span className="text-gray-400 dark:text-gray-500">{labelPayment(o.paymentMethod)}</span>
                    </div>
                    <span className="text-gray-400 dark:text-gray-500">{fmtDateTime(o.createdAt)}</span>
                  </div>

                  <div className="mt-2.5 pt-2.5 border-t border-gray-100 dark:border-gray-700">
                    <Actions o={o} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="shrink-0 mt-3">
        <Pagination page={page} totalPages={meta.pages} onChange={p => patch({ posPage: p })} />
      </div>

      {detailOrder && (
        <PosOrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} />
      )}

      {preview && (
        <InvoicePreviewModal invoiceNo={preview.no} title={preview.title} onClose={() => setPreview(null)} />
      )}

      {storeModal && (
        <PosStoreInvoiceModal
          order={storeModal}
          onClose={() => setStoreModal(null)}
          onIssued={invoiceNo => { showToast(`✅ Phát hành OK (có mã CH) — ${invoiceNo}`); setRefreshKey(k => k + 1) }}
        />
      )}

      {modal && (
        <InvoiceModal
          source={modal._giftMode ? 'pos-gift' : 'pos'}
          order={modal}
          onClose={() => setModal(null)}
          onIssued={invoiceNo => { setModal(null); onIssued(invoiceNo) }}
        />
      )}

      {/* 2026-12-30 (Phase #4) — Confirm xóa đơn đã đồng bộ */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
             onClick={() => !deleting && setDeleteModal(null)}>
          <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm overflow-hidden"
               onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
              <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">Xóa đơn đã đồng bộ?</h3>
            </div>
            <div className="px-5 py-4 space-y-3 text-sm text-gray-600 dark:text-gray-300">
              <p>Bạn chắc chắn muốn xóa đơn <b className="font-mono text-gray-900 dark:text-gray-100">{deleteModal.orderCode}</b>?</p>
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                Nếu đơn đang chờ trong hàng đợi, nó sẽ bị gỡ khỏi hàng đợi phát hành. Đơn đã phát hành hóa đơn thì không thể xóa.
              </div>
            </div>
            <div className="px-5 py-4 border-t border-gray-100 dark:border-gray-800 flex gap-3">
              <button onClick={() => setDeleteModal(null)} disabled={deleting}
                className="flex-1 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-medium text-sm transition-colors disabled:opacity-50">
                Hủy
              </button>
              <button onClick={confirmDelete} disabled={deleting}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {deleting ? 'Đang xóa…' : '🗑️ Xóa đơn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}