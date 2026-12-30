import { useState, useEffect, useCallback, useRef } from 'react'
import DateRangePicker from '../../components/DateRangePicker'
import InvoiceDetailBadge from '../../components/InvoiceDetailBadge'
import Pagination from '../../components/Pagination'
import InvoiceModal from '../../components/InvoiceModal'
import InvoiceInfoModal from '../../components/InvoiceInfoModal'
import InvoicePreviewModal from '../../components/InvoicePreviewModal'
import SendInvoiceMail from '../../components/SendInvoiceMail'
import IssuePoolButton from '../../components/IssuePoolButton'
import { getSaleInvoiceOrders, getSaleOrderTypes, sendSaleInvoiceMail, reconcileSaleInvoices } from '../../services/api'
import { fmtCurrency, fmtDateTime, todayVN, labelPayment } from '../../utils/format'

const PAGE_SIZE = 50

const STATUS = {
  PENDING:    { l: 'Chờ xác nhận', cls: 'bg-yellow-100 text-yellow-700 dark:text-yellow-300' },
  CONFIRMED:  { l: 'Đã xác nhận',  cls: 'bg-blue-100 text-blue-700 dark:text-blue-300' },
  PREPARING:  { l: 'Đang chuẩn bị', cls: 'bg-blue-100 text-blue-700 dark:text-blue-300' },
  READY:      { l: 'Sẵn sàng',     cls: 'bg-indigo-100 text-indigo-700 dark:text-indigo-300' },
  DELIVERING: { l: 'Đang giao',    cls: 'bg-indigo-100 text-indigo-700 dark:text-indigo-300' },
  COMPLETED:  { l: 'Hoàn thành',   cls: 'bg-green-100 text-green-700 dark:text-green-300' },
  CANCELLED:  { l: 'Đã hủy',       cls: 'bg-red-100 text-red-600 dark:text-red-400' },
  FAILED:     { l: 'Thất bại',     cls: 'bg-red-100 text-red-600 dark:text-red-400' },
}

const TYPE_LABEL = { WHOLESALE: 'Sỉ', RETAIL: 'Lẻ', SI: 'Sỉ', LE: 'Lẻ' }
const typeLabel = t => (t ? (TYPE_LABEL[String(t).toUpperCase()] || t) : '')

const isIssued = o => o.eInvoiceStatus === 'ISSUED' || !!o.eInvoiceNo
const canMail  = o => isIssued(o) && !!o.invoiceDetail?.taxCode
const mailEmail = o => o.invoiceDetail?.email || o.invoiceEmail || o.customerEmail || ''

function rowCls(o) {
  if (isIssued(o)) return 'bg-emerald-50 dark:bg-emerald-900/30'
  if (o.invoiceSubmitted) return 'bg-orange-50 dark:bg-orange-900/30'
  return ''
}

export default function SaleOrdersTab({ pageState, showToast }) {
  const { get, getNum, patch } = pageState
  const today = todayVN()

  const fromDate = get('saleFrom', today)
  const toDate   = get('saleTo', today)
  const page     = getNum('salePage', 0)
  const type     = get('saleType', '')
  const q        = get('saleQ', '')

  const [orders, setOrders] = useState([])
  const [meta, setMeta] = useState({ total: 0, pages: 0 })
  const [types, setTypes] = useState([])
  const [loading, setLoading] = useState(false)
  const [modal, setModal] = useState(null)
  const [infoModal, setInfoModal] = useState(null)
  const [preview, setPreview] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [search, setSearch] = useState(q)
  const [syncing, setSyncing] = useState(false)
  const searchTimer = useRef()

  // 2026-12-18: Đồng bộ HĐ đã phát hành (Cách A) — nút sync trên toolbar.
  const handleSync = async () => {
    setSyncing(true)
    try {
      const r = await reconcileSaleInvoices()
      const n = r.data?.data?.updated ?? 0
      showToast(n > 0 ? `✅ Đã đồng bộ ${n} hóa đơn đã phát hành` : 'Không có hóa đơn mới để đồng bộ')
      if (n > 0) setRefreshKey(k => k + 1)
    } catch (e) {
      showToast('Lỗi đồng bộ: ' + (e.response?.data?.message || e.message), false)
    } finally {
      setSyncing(false)
    }
  }

  useEffect(() => { setSearch(q) }, [q])

  useEffect(() => {
    getSaleOrderTypes()
      .then(r => setTypes((r.data?.data || []).filter(t => t && t.value)))
      .catch(() => setTypes([]))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await getSaleInvoiceOrders(page, PAGE_SIZE, fromDate, toDate, type || undefined, q || undefined)
      const d = r.data?.data
      setOrders(d?.content || [])
      setMeta({ total: d?.totalElements || 0, pages: d?.totalPages || 0 })
    } catch (e) {
      showToast('Lỗi tải dữ liệu: ' + e.message, false)
    } finally {
      setLoading(false)
    }
  }, [fromDate, toDate, page, type, q, refreshKey])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load() }, [load])

  const handleRangeChange = (f, t) => patch({ saleFrom: f, saleTo: t, salePage: 0 })
  const handleTypeChange  = e => patch({ saleType: e.target.value, salePage: 0 })

  const handleSearchChange = e => {
    const v = e.target.value
    setSearch(v)
    clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => patch({ saleQ: v, salePage: 0 }), 400)
  }
  useEffect(() => () => clearTimeout(searchTimer.current), [])

  const StatusBadge = ({ o }) => (
    <span className={`badge text-xs ${STATUS[o.status]?.cls || 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'}`}>
      {STATUS[o.status]?.l || o.status}
    </span>
  )

  const InfoCell = ({ o }) => (
    <div className="flex flex-col items-start gap-1.5">
      <InvoiceDetailBadge o={o} issued={isIssued(o)} />
      <button onClick={() => setInfoModal(o)}
        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 hover:underline">
        {isIssued(o)
          ? '👁 Xem thông tin / QR'
          : (o.invoiceSubmitted ? '✏️ Sửa thông tin / QR' : '➕ Nhập thông tin / QR')}
      </button>
    </div>
  )

  // 2026-12-18: Nhãn trạng thái HĐ khi CHƯA phát hành (đồng bộ với đơn tạo từ
  //   Flutter — vòng đời einvoice_status: null→QUEUED→ISSUING→DRAFT|ISSUED|ERROR).
  const DRAFT_LABEL = {
    DRAFT:   'HĐ nháp — chưa phát hành',
    QUEUED:  'Đang chờ phát hành',
    ISSUING: 'Đang phát hành…',
    ERROR:   'Phát hành lỗi — thử lại',
  }

  const Actions = ({ o }) => {
    // ── 2026-12-18: Đơn tạo TRƯỚC mốc chuỗi hóa đơn → không xuất HĐ được
    //    (sai thứ tự số trong dải). Ẩn mọi nút, chỉ hiện badge. ──
    if (o.noInvoice && !isIssued(o)) {
      return (
        <span className="badge text-xs w-fit bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
          🚫 Không có hóa đơn
        </span>
      )
    }
    // ── Đã phát hành: xem HĐ chính thức (theo số HĐ) + gửi mail ──
    if (isIssued(o)) {
      return (
        <div className="flex flex-col gap-1.5">
          <button
            onClick={() => {
              if (!o.eInvoiceNo) { showToast('❌ Đơn chưa có số hóa đơn', false); return }
              setPreview({ no: o.eInvoiceNo, title: `Hóa đơn ${o.orderCode}` })
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg
              bg-emerald-600 text-white hover:bg-emerald-500 active:scale-95 transition shadow-sm">
            <span>📄</span> {o.eInvoiceNo ? 'Xem HĐ số' : 'Xem hóa đơn'}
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
            defaultEmail={mailEmail(o)}
            showToast={showToast}
            sendFn={email => sendSaleInvoiceMail(o.orderCode, email)}
          />
        </div>
      )
    }

    // ── Chưa phát hành (nháp từ Flutter / chưa tạo / lỗi): xem nháp + phát hành ──
    const st = o.eInvoiceStatus
    return (
      <div className="flex flex-col gap-1.5">
        {DRAFT_LABEL[st] && (
          <span className={`badge text-xs w-fit ${st === 'ERROR'
            ? 'bg-red-100 text-red-600 dark:text-red-400'
            : 'bg-amber-100 text-amber-700 dark:text-amber-300'}`}>
            🧾 {DRAFT_LABEL[st]}
          </span>
        )}
        <button
          onClick={() => setModal(o)}
          title="Xem bản thể hiện hóa đơn nháp (chưa phát hành)"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg
            bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-700
            text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30
            active:scale-95 transition shadow-sm">
          <span>👁</span> Xem hóa đơn nháp
        </button>
        <button
          onClick={() => setModal(o)}
          title="Phát hành hóa đơn điện tử chính thức cho đơn này"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg
            bg-blue-600 text-white hover:bg-blue-500 active:scale-95 transition shadow-sm">
          <span>🧾</span> {st === 'ERROR' ? 'Phát hành lại' : 'Phát hành hóa đơn'}
        </button>
      </div>
    )
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Đơn bán sỉ / lẻ</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {meta.total} đơn · {type ? typeLabel(type) : 'Tất cả loại'} · {fromDate === toDate ? fromDate : `${fromDate} → ${toDate}`}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <input
            value={search}
            onChange={handleSearchChange}
            placeholder="🔍 Mã đơn, tên KH, SĐT, MST..."
            className="px-3 py-2 w-full sm:w-56 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm outline-none focus:border-blue-500 transition-colors shadow-sm placeholder:text-gray-400"
          />

          {types.length > 0 && (
            <select
              value={type}
              onChange={handleTypeChange}
              className="px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:border-blue-400 transition-colors shadow-sm outline-none focus:border-blue-500">
              <option value="">Tất cả loại đơn</option>
              {types.map(t => <option key={t.value} value={t.value}>{t.label || typeLabel(t.value)}</option>)}
            </select>
          )}

          <DateRangePicker fromDate={fromDate} toDate={toDate} onChange={handleRangeChange} />

          {/* 2026-12-30 (Phase #3) — hàng đợi phát hành dùng chung POS + sỉ/lẻ */}
          <IssuePoolButton showToast={showToast} />

          <button onClick={handleSync} disabled={syncing}
            title="Đồng bộ hóa đơn đã phát hành từ Viettel (cho đơn đã có transactionUuid)"
            className="btn-secondary disabled:opacity-50">
            <svg className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span className="hidden sm:inline">{syncing ? 'Đang đồng bộ…' : 'Đồng bộ HĐ'}</span>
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
          { cls: 'bg-orange-100 border-orange-300',   lbl: 'Có MST — xuất HĐ công ty' },
          { cls: 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700',          lbl: 'Khách lẻ / chưa có MST' },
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
            <p className="font-medium">Không có đơn bán sỉ/lẻ nào</p>
            <p className="text-sm mt-1 text-gray-300">Thử đổi bộ lọc hoặc khoảng thời gian</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                    {['Mã đơn / Loại', 'Khách hàng', 'Thông tin HĐ', 'Tiền hàng', 'VAT',
                      'Thành tiền', 'Thời gian tạo', 'Hành động'].map(h => (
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
                        <p className="font-semibold text-gray-900 dark:text-gray-100">{o.orderCode}</p>
                        {o.type && <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">📦 {o.typeLabel || typeLabel(o.type)}</p>}
                        <div className="mt-1"><StatusBadge o={o} /></div>
                      </td>
                      <td className="px-4 py-3 min-w-[150px]">
                        <p className="text-gray-800 dark:text-gray-100 font-medium">
                          {o.customerName || <span className="text-gray-300 italic">Khách lẻ</span>}
                        </p>
                        {o.customerPhone && <p className="text-xs text-gray-400 dark:text-gray-500">{o.customerPhone}</p>}
                        {o.invoiceDetail?.companyName && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">🏢 {o.invoiceDetail.companyName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3"><InfoCell o={o} /></td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-gray-800 dark:text-gray-100">{fmtCurrency(o.totalAmount)}</p>
                        {o.discountAmount > 0 && (
                          <p className="text-xs text-red-500">
                            - {fmtCurrency(o.discountAmount)}{o.discountRate > 0 && ` (${o.discountRate}%)`}
                          </p>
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
                      <td className="px-4 py-3 min-w-[130px]"><Actions o={o} /></td>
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
                      <p className="font-semibold text-gray-900 dark:text-gray-100">{o.orderCode}</p>
                      {o.type && <p className="text-xs text-blue-600 dark:text-blue-400">📦 {o.typeLabel || typeLabel(o.type)}</p>}
                    </div>
                    <StatusBadge o={o} />
                  </div>

                  <p className="text-sm text-gray-800 dark:text-gray-100 font-medium mt-1.5">
                    {o.customerName || <span className="text-gray-300 italic">Khách lẻ</span>}
                  </p>
                  {o.customerPhone && <p className="text-xs text-gray-400 dark:text-gray-500">{o.customerPhone}</p>}
                  {o.invoiceDetail?.companyName && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">🏢 {o.invoiceDetail.companyName}</p>
                  )}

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

                  <div className="flex items-center justify-between mt-2 text-xs text-gray-400 dark:text-gray-500">
                    <span>{labelPayment(o.paymentMethod)}</span>
                    <span>{fmtDateTime(o.createdAt)}</span>
                  </div>

                  <div className="mt-2.5 pt-2.5 border-t border-gray-100 dark:border-gray-700"><InfoCell o={o} /></div>
                  <div className="mt-2.5"><Actions o={o} /></div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="shrink-0 mt-3">
        <Pagination page={page} totalPages={meta.pages} onChange={p => patch({ salePage: p })} />
      </div>

      {infoModal && (
        <InvoiceInfoModal
          order={infoModal}
          onClose={() => setInfoModal(null)}
          onSaved={() => {
            setInfoModal(null)
            showToast('✅ Đã cập nhật thông tin xuất hóa đơn')
            setRefreshKey(k => k + 1)
          }}
        />
      )}

      {preview && (
        <InvoicePreviewModal invoiceNo={preview.no} title={preview.title} onClose={() => setPreview(null)} />
      )}

      {modal && (
        <InvoiceModal
          source="sale"
          order={modal}
          onClose={() => setModal(null)}
          onIssued={invoiceNo => {
            setModal(null)
            showToast(`✅ Phát hành OK — ${invoiceNo}`)
            setRefreshKey(k => k + 1)
          }}
        />
      )}
    </div>
  )
}
