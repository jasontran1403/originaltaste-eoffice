import { useEffect, useState } from 'react'
import { getExternalCredential } from '../services/api'
import { fmtRemain } from './GrabCookieModal'

export default function CookieButton({ platform = 'GRAB_FOOD', label = 'Cookie Grab', refreshKey = 0, onOpen }) {
  const [expiresAt, setExpiresAt] = useState(null)
  const [hasCookie, setHasCookie] = useState(false)
  const [remain, setRemain] = useState(null)

  useEffect(() => {
    let alive = true
    getExternalCredential(platform)
      .then(r => {
        if (!alive) return
        const d = r.data?.data || {}
        setExpiresAt(d.tokenExpiresAt ?? null)
        setHasCookie(!!d.hasCookie)
      })
      .catch(() => { if (alive) setHasCookie(false) })
    return () => { alive = false }
  }, [platform, refreshKey])

  useEffect(() => {
    if (expiresAt == null) { setRemain(null); return }
    const update = () => setRemain(expiresAt - Date.now())
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [expiresAt])

  const expired = remain != null && remain <= 0

  return (
    <button
      onClick={onOpen}
      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold
        bg-emerald-600 text-white hover:bg-emerald-500 active:scale-95 transition whitespace-nowrap"
    >
      <span>🍜</span> {label}
      {hasCookie && expiresAt != null && (
        <span className={`ml-1 px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums
          ${expired ? 'bg-red-500 text-white' : 'bg-white/25 text-white'}`}>
          {expired ? 'Hết hạn' : fmtRemain(remain)}
        </span>
      )}
    </button>
  )
}