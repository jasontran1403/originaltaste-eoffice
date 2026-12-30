// src/components/IssuePoolButton.jsx
//
// 2026-12-30 (Phase #3, cải tiến Phase #5) — Nút + modal "Hàng đợi phát hành
// hóa đơn" (pool), dùng CHUNG cho cả POS và Bán sỉ/lẻ.
//
// Cột hiển thị (đúng thứ tự yêu cầu):
//   Mã đơn hàng → Số tiền → Thuế → Thời gian phát hành
//
// REALTIME (không cần bấm làm mới):
//   Nghe WS /topic/einvoice/issue-pool
//     - "added"   → thêm đơn vào pool (khi enqueue phát hành)
//     - "removed" → đơn đã phát hành xong HOẶC bị xóa → BỎ khỏi pool ngay
//     - "failed"  → đơn phát hành lỗi → bỏ khỏi pool + toast lỗi
//
// Phase #5 — Sửa để KHÔNG dựng lại WS mỗi lần parent re-render:
//   - showToast giữ trong ref (không đưa vào deps) → effect WS chỉ chạy 1 lần.
//   - Mỗi lần WS (re)connect → tự load lại snapshot (resync, phòng khi rớt
//     mạng bỏ lỡ event). Nhờ đó pool luôn đúng mà không cần làm mới tay.

import { useEffect, useRef, useState, useCallback } from 'react'
import { Client } from '@stomp/stompjs'
import SockJS from 'sockjs-client'
import { getIssuePool, WS_BASE } from '../services/api'
import { fmtVnd, fmtDateTime } from '../utils/format'

const KIND_LABEL = {
  POS_SYNC:     { text: 'POS đồng bộ', cls: 'bg-blue-100 text-blue-700' },
  POS_RETAIL:   { text: 'POS khách lẻ', cls: 'bg-indigo-100 text-indigo-700' },
  POS_BUSINESS: { text: 'POS doanh nghiệp', cls: 'bg-violet-100 text-violet-700' },
  SALE:         { text: 'Sỉ/lẻ', cls: 'bg-emerald-100 text-emerald-700' },
}

export default function IssuePoolButton({ showToast }) {
  const [open, setOpen]   = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)

  // showToast có thể đổi reference mỗi render (parent không memo hóa) → giữ ref
  // để effect WS không phải phụ thuộc vào nó.
  const showToastRef = useRef(showToast)
  showToastRef.current = showToast
  const clientRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await getIssuePool()
      setItems(r.data?.data || [])
    } catch (e) {
      showToastRef.current?.('Lỗi tải hàng đợi: ' + e.message, false)
    } finally {
      setLoading(false)
    }
  }, [])

  // Mở WS 1 LẦN khi mounted. Deps rỗng → không dựng lại khi parent re-render.
  useEffect(() => {
    load()   // snapshot ban đầu để có badge ngay

    const client = new Client({
      webSocketFactory: () => new SockJS(WS_BASE + '/ws'),
      reconnectDelay: 3000, heartbeatIncoming: 10000, heartbeatOutgoing: 10000,
      onConnect: () => {
        // Resync mỗi lần (re)connect — phòng khi rớt mạng bỏ lỡ event.
        load()
        client.subscribe('/topic/einvoice/issue-pool', (msg) => {
          let ev
          try { ev = JSON.parse(msg.body) } catch { return }
          if (ev.type === 'added' && ev.item) {
            setItems(prev => {
              if (prev.some(x => x.id === ev.item.id)) return prev
              const next = [...prev, ev.item]
              next.sort((a, b) => (a.issueAt || 0) - (b.issueAt || 0))
              return next
            })
          } else if (ev.type === 'removed' || ev.type === 'failed') {
            setItems(prev => prev.filter(x => x.id !== ev.id))
            if (ev.type === 'failed') {
              showToastRef.current?.(`Phát hành lỗi đơn ${ev.orderCode || ''}: ${ev.error || ''}`, false)
            } else if (ev.orderCode) {
              showToastRef.current?.(`✅ Đã phát hành đơn ${ev.orderCode}`)
            }
          }
        })
      },
    })
    client.activate()
    clientRef.current = client
    return () => { try { client.deactivate() } catch { /* noop */ } }
  }, [load])

  const count = items.length

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Hàng đợi phát hành hóa đơn (POS + sỉ/lẻ dùng chung) — cập nhật realtime"
        className="relative inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg
                   bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100
                   dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800 transition-colors">
        <span>⏳</span>
        <span className="hidden sm:inline">Hàng đợi phát hành</span>
        {count > 0 && (
          <span className="ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5
                           text-xs font-bold rounded-full bg-amber-500 text-white">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
             onClick={() => setOpen(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh]
                          flex flex-col overflow-hidden"
               onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 dark:border-gray-800">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
                  ⏳ Hàng đợi phát hành hóa đơn
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {count} đơn đang chờ · tự cập nhật realtime (thêm khi phát hành, biến mất khi xong/xóa)
                </p>
              </div>
              <button onClick={() => setOpen(false)}
                      className="w-8 h-8 flex items-center justify-center rounded-md
                                 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">✕</button>
            </div>

            <div className="overflow-auto">
              {loading && items.length === 0 ? (
                <div className="py-16 text-center text-gray-400 text-sm">Đang tải…</div>
              ) : items.length === 0 ? (
                <div className="py-16 text-center text-gray-400 text-sm">
                  Không có đơn nào trong hàng đợi.
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                    <tr>
                      <th className="text-left  px-4 py-2.5 font-semibold">Mã đơn hàng</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Số tiền</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Thuế</th>
                      <th className="text-left  px-4 py-2.5 font-semibold">Thời gian phát hành</th>
                      <th className="text-left  px-4 py-2.5 font-semibold">Nguồn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(it => {
                      const k = KIND_LABEL[it.kind] || { text: it.kind, cls: 'bg-gray-100 text-gray-600' }
                      const processing = it.status === 'PROCESSING'
                      return (
                        <tr key={it.id}
                            className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                          <td className="px-4 py-2.5 font-mono font-medium text-gray-800 dark:text-gray-100">
                            {it.orderCode}
                            {processing && (
                              <span className="ml-2 text-[11px] text-amber-600">● đang phát hành</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right text-gray-800 dark:text-gray-100">{fmtVnd(it.amount)}</td>
                          <td className="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">{fmtVnd(it.taxAmount)}</td>
                          <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">{fmtDateTime(it.issueAt)}</td>
                          <td className="px-4 py-2.5">
                            <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${k.cls}`}>{k.text}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
