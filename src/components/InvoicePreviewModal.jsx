import { useEffect, useRef, useState } from 'react'
import { getInvoicePdf } from '../services/api'

export default function InvoicePreviewModal({ invoiceNo, title, onClose }) {
  const [state, setState] = useState('loading')
  const [errMsg, setErrMsg] = useState('')
  const [zoom, setZoom] = useState(80)
  const [blobUrl, setBlobUrl] = useState(null)
  const blobUrlRef = useRef(null)

  useEffect(() => {
    let alive = true
    setState('loading')
    getInvoicePdf(invoiceNo)
      .then(url => {
        if (!alive) { URL.revokeObjectURL(url); return }
        blobUrlRef.current = url
        setBlobUrl(url)
        setState('ready')
      })
      .catch(e => {
        if (!alive) return
        setErrMsg(e?.response?.data?.message || e.message || 'Không tải được hóa đơn')
        setState('error')
      })
    return () => {
      alive = false
      if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null }
    }
  }, [invoiceNo])

  const download = () => {
    if (!blobUrl) return
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = `${invoiceNo || 'hoa-don'}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const zoomIn = () => setZoom(z => Math.min(300, z + 25))
  const zoomOut = () => setZoom(z => Math.max(50, z - 25))
  const zoomReset = () => setZoom(100)

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-5xl h-[92vh] bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{title || 'Hóa đơn'}</h3>
            {invoiceNo && <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">{invoiceNo}</p>}
          </div>
          <div className="flex items-center gap-1.5">
            {state === 'ready' && (
              <>
                <div className="flex items-center rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
                  <button onClick={zoomOut} title="Thu nhỏ"
                    className="px-2.5 py-1.5 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-base font-bold leading-none">−</button>
                  <button onClick={zoomReset} title="Về 100%"
                    className="px-1 py-1.5 text-xs text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 tabular-nums w-12">{zoom}%</button>
                  <button onClick={zoomIn} title="Phóng to"
                    className="px-2.5 py-1.5 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-base font-bold leading-none">+</button>
                </div>
                <button onClick={download}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 active:scale-95 transition">
                  <span>⬇</span> Tải về
                </button>
              </>
            )}
            <button onClick={onClose}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 dark:text-gray-500 hover:bg-gray-200">✕</button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-gray-100 dark:bg-gray-700">
          {state === 'loading' && (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 dark:text-gray-400">
              <svg className="w-10 h-10 animate-spin text-emerald-500 mb-3" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              <p className="text-sm font-medium">Đang chuẩn bị hóa đơn...</p>
            </div>
          )}
          {state === 'error' && (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="text-4xl mb-3">⚠️</div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-200">Không tải được hóa đơn</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 max-w-sm">{errMsg}</p>
            </div>
          )}
          {state === 'ready' && blobUrl && (
            <iframe
              key={zoom}
              title="invoice-pdf"
              src={`${blobUrl}#toolbar=0&navpanes=0&zoom=${zoom}`}
              className="w-full h-full border-0"
            />
          )}
        </div>
      </div>
    </div>
  )
}
