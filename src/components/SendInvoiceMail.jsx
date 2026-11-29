import { useState } from 'react'
import { sendInvoiceMail } from '../services/api'

export default function SendInvoiceMail({ order, canSend, defaultEmail = '', showToast, sendFn }) {
  const [email, setEmail] = useState(defaultEmail || '')
  const [sending, setSending] = useState(false)

  if (!canSend) {
    return <p className="text-[11px] text-gray-400 px-1 mt-1">Khách lẻ — không gửi mail</p>
  }

  const send = async () => {
    const v = email.trim()
    if (!v) { showToast?.('Nhập email nhận hóa đơn', false); return }
    setSending(true)
    try {
      await (sendFn ? sendFn(v) : sendInvoiceMail(order.id, v))
      showToast?.('✅ Đã gửi hóa đơn tới ' + v)
    } catch (e) {
      showToast?.(e?.response?.data?.message || 'Gửi mail thất bại', false)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex items-center gap-1 mt-1.5">
      <input
        type="email"
        inputMode="email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        placeholder="email nhận HĐ"
        className="min-w-0 flex-1 px-2 py-1.5 text-xs border border-gray-200 rounded-md outline-none focus:border-sky-500"
      />
      <button
        onClick={send}
        disabled={sending}
        className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-sky-600 text-white hover:bg-sky-500 active:scale-95 transition disabled:opacity-60 whitespace-nowrap">
        {sending ? '...' : '✉ Gửi'}
      </button>
    </div>
  )
}