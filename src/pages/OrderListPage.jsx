import { useEffect, useState } from 'react'
import PosOrdersTab from './tabs/PosOrdersTab'
import SaleOrdersTab from './tabs/SaleOrdersTab'
import GrabCookieModal, { fmtRemain } from '../components/GrabCookieModal'
import { getExternalCredential } from '../services/api'
import { usePageState } from '../hooks/usePageState'

const TABS = [
  { key: 'sale', icon: '📦', label: 'Bán sỉ/lẻ' },
  { key: 'pos',  icon: '🏪', label: 'POS' },
]

export default function OrderListPage() {
  const pageState = usePageState()
  const [toast, setToast] = useState(null)
  const [cookieOpen, setCookieOpen] = useState(false)
  const [cookieExpiresAt, setCookieExpiresAt] = useState(null)
  const [cookieHasCookie, setCookieHasCookie] = useState(false)
  const [nowTick, setNowTick] = useState(Date.now())

  const tab = pageState.get('tab', 'sale')
  const activeTab = TABS.some(t => t.key === tab) ? tab : 'sale'

  const showToast = (msg, ok = true) => {
    setToast({ msg, ok })
    setTimeout(() => setToast(null), 4000)
  }

  const loadCookieStatus = async () => {
    try {
      const r = await getExternalCredential('GRAB_FOOD')
      const d = r.data?.data || {}
      setCookieExpiresAt(d.tokenExpiresAt ?? null)
      setCookieHasCookie(!!d.hasCookie)
    } catch {
      setCookieHasCookie(false)
    }
  }

  useEffect(() => {
    loadCookieStatus()
    const id = setInterval(() => setNowTick(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const cookieRemain = cookieExpiresAt != null ? cookieExpiresAt - nowTick : null
  const cookieExpired = cookieRemain != null && cookieRemain <= 0

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)]">
      {toast && (
        <div className={`fixed top-16 right-4 z-50 px-5 py-3 rounded-xl shadow-xl text-sm font-medium text-white max-w-[90vw]
          ${toast.ok ? 'bg-emerald-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}

      {/* ❖ Header: tiêu đề + nút mở modal cookie */}
      <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
        <h1 className="text-xl font-bold text-gray-900">Quản lý hóa đơn</h1>
        <button
          onClick={() => setCookieOpen(true)}
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold
            bg-emerald-600 text-white hover:bg-emerald-500 active:scale-95 transition whitespace-nowrap"
        >
          <span>🍜</span> Cookie Grab
          {cookieHasCookie && cookieExpiresAt != null && (
            <span className={`ml-1 px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums
              ${cookieExpired ? 'bg-red-500 text-white' : 'bg-white/25 text-white'}`}>
              {cookieExpired ? 'Hết hạn' : fmtRemain(cookieRemain)}
            </span>
          )}
        </button>
      </div>

      <GrabCookieModal
        open={cookieOpen}
        platform="GRAB_FOOD"
        onClose={() => { setCookieOpen(false); loadCookieStatus() }}
        showToast={showToast}
      />

      <div className="flex items-center gap-1 mb-4 border-b border-gray-200 shrink-0">
        {TABS.map(({ key, icon, label }) => (
          <button
            key={key}
            onClick={() => pageState.patch({ tab: key })}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors
              ${activeTab === key
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'}`}
          >
            <span>{icon}</span>{label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        {activeTab === 'pos'
          ? <PosOrdersTab  pageState={pageState} showToast={showToast} />
          : <SaleOrdersTab pageState={pageState} showToast={showToast} />}
      </div>
    </div>
  )
}