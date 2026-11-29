import { fmtCurrency, fmtDateTime, labelOrderSource, labelPayment, orderSourceBadge } from '../utils/format'

const num = v => (v == null ? 0 : Number(v))
const qtyFmt = n => num(n).toFixed(2)
const fmtTax = v =>
  v == null ? '—'
    : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 }).format(v)

function computeLine(it) {
  const p = num(it.vatPercent)
  const qty = it.looseSale && it.looseQuantity != null ? num(it.looseQuantity) : num(it.quantity)
  const unit = it.looseSale ? (it.looseUnit || 'Phần') : 'Phần'
  const grossLine = num(it.subtotal)
  const unitGross = qty > 0 ? grossLine / qty : grossLine
  const unitTax = p > 0 ? unitGross * p / (100 + p) : 0
  const taxAmount = p > 0 ? Math.round(grossLine * p / (100 + p)) : 0
  const amountNoTax = grossLine - taxAmount
  const unitNoTax = qty > 0 ? Math.round(amountNoTax / qty) : amountNoTax
  return { p, qty, unit, grossLine, unitTax, taxAmount, amountNoTax, unitNoTax }
}

export default function PosOrderDetailModal({ order, onClose }) {
  if (!order) return null
  const items = order.items || []

  const rows = items.map(it => ({ it, calc: computeLine(it) }))

  const totalNoTax = rows.reduce((s, r) => s + r.calc.amountNoTax, 0)
  const totalVat   = rows.reduce((s, r) => s + r.calc.taxAmount, 0)

  const byRate = {}
  rows.forEach(r => { byRate[r.calc.p] = (byRate[r.calc.p] || 0) + r.calc.taxAmount })
  const rates = Object.keys(byRate).map(Number).sort((a, b) => a - b)

  const discount = num(order.discountAmount)

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-4xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-4 sm:px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">{order.orderCode}</h3>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-gray-500 dark:text-gray-400">
              {order.orderSource && (
                <span className={`px-2 py-0.5 rounded-md font-semibold ${orderSourceBadge(order.orderSource)}`}>
                  {labelOrderSource(order.orderSource)}
                </span>
              )}
              <span>· {labelPayment(order.paymentMethod)} · {fmtDateTime(order.createdAt)}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto">
          {rows.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-10">Không có dữ liệu món</p>
          ) : (
            <>
              <table className="hidden md:table w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    <th className="text-left   px-6 py-2.5 font-semibold">Món</th>
                    <th className="text-right  px-3 py-2.5 font-semibold whitespace-nowrap">SL</th>
                    <th className="text-center px-3 py-2.5 font-semibold whitespace-nowrap">ĐVT</th>
                    <th className="text-right  px-3 py-2.5 font-semibold whitespace-nowrap">Đơn giá trước thuế</th>
                    <th className="text-right  px-6 py-2.5 font-semibold whitespace-nowrap">Thành tiền trước thuế</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {rows.map(({ it, calc }, i) => (
                    <tr key={i}>
                      <td className="px-6 py-3 align-top">
                        <p className="font-semibold text-gray-900 dark:text-gray-100">{it.productName}</p>
                        {it.addonAmount > 0 && (
                          <p className="text-xs text-amber-600 mt-0.5">gồm {fmtCurrency(it.addonAmount)} món thêm</p>
                        )}
                        {it.note && <p className="text-xs text-gray-400 dark:text-gray-500 italic mt-0.5">{it.note}</p>}
                      </td>
                      <td className="px-3 py-3 text-right align-top whitespace-nowrap text-gray-700 dark:text-gray-200 tabular-nums">
                        {qtyFmt(calc.qty)}
                      </td>
                      <td className="px-3 py-3 text-center align-top whitespace-nowrap">
                        <p className="text-gray-600 dark:text-gray-300">{calc.unit}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">VAT {calc.p}%</p>
                      </td>
                      <td className="px-3 py-3 text-right align-top whitespace-nowrap">
                        <p className="text-gray-700 dark:text-gray-200">{fmtCurrency(calc.unitNoTax)}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{fmtTax(calc.unitTax)}</p>
                      </td>
                      <td className="px-6 py-3 text-right align-top whitespace-nowrap">
                        <p className="font-bold text-gray-900 dark:text-gray-100">{fmtCurrency(calc.amountNoTax)}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{fmtCurrency(calc.taxAmount)}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="md:hidden px-3 py-3 space-y-3">
                {rows.map(({ it, calc }, i) => (
                  <div key={i} className="rounded-xl border border-gray-100 dark:border-gray-700 p-3">
                    <p className="font-semibold text-gray-900 dark:text-gray-100">{it.productName}</p>
                    {it.addonAmount > 0 && (
                      <p className="text-xs text-amber-600 mt-0.5">gồm {fmtCurrency(it.addonAmount)} món thêm</p>
                    )}
                    {it.note && <p className="text-xs text-gray-400 dark:text-gray-500 italic mt-0.5">{it.note}</p>}

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-2.5 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">SL</span>
                        <span className="text-gray-800 dark:text-gray-100 tabular-nums">{qtyFmt(calc.qty)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">ĐVT</span>
                        <span className="text-gray-800 dark:text-gray-100">{calc.unit}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">Tỷ suất thuế</span>
                        <span className="text-gray-800 dark:text-gray-100">VAT {calc.p}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">Thuế (1 món)</span>
                        <span className="text-gray-800 dark:text-gray-100">{fmtTax(calc.unitTax)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">Đơn giá trước thuế</span>
                        <span className="text-gray-800 dark:text-gray-100">{fmtCurrency(calc.unitNoTax)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">Tổng thuế</span>
                        <span className="text-gray-800 dark:text-gray-100">{fmtCurrency(calc.taxAmount)}</span>
                      </div>
                      <div className="flex justify-between col-span-2 pt-1.5 border-t border-gray-50">
                        <span className="text-gray-400 dark:text-gray-500 text-xs">Thành tiền trước thuế</span>
                        <span className="font-bold text-gray-900 dark:text-gray-100">{fmtCurrency(calc.amountNoTax)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="px-4 sm:px-6 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500 dark:text-gray-400">Tạm tính</span>
            <span className="font-medium text-gray-800 dark:text-gray-100">{fmtCurrency(totalNoTax)}</span>
          </div>

          <div className="flex items-center justify-between text-sm mt-1.5">
            <span className="text-gray-500 dark:text-gray-400">VAT</span>
            <span className="font-medium text-gray-800 dark:text-gray-100">{fmtCurrency(totalVat)}</span>
          </div>
          {rates.map(r => (
            <div key={r} className="flex items-center justify-between text-xs mt-1 pl-4 text-gray-400 dark:text-gray-500">
              <span>VAT {r}%</span>
              <span>{fmtCurrency(byRate[r])}</span>
            </div>
          ))}

          {discount > 0 && (
            <div className="flex items-center justify-between text-sm mt-1.5">
              <span className="text-gray-500 dark:text-gray-400">Giảm giá</span>
              <span className="font-medium text-red-500">- {fmtCurrency(discount)}</span>
            </div>
          )}

          <div className="flex items-center justify-between text-base mt-2.5 pt-2.5 border-t border-gray-200 dark:border-gray-700">
            <span className="font-semibold text-gray-700 dark:text-gray-200">Tổng tiền</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-300">{fmtCurrency(order.finalAmount)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
