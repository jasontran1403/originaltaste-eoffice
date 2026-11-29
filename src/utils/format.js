export const fmtCurrency = v =>
  v == null ? '—' : new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(v)

export const fmtDateTime = ms => {
  if (!ms) return '—'
  return new Intl.DateTimeFormat('vi-VN',{
    timeZone:'Asia/Ho_Chi_Minh',
    day:'2-digit',month:'2-digit',year:'numeric',
    hour:'2-digit',minute:'2-digit'
  }).format(new Date(ms))
}

export const todayVN = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh'
  }).format(new Date())
}

/** Kiểm tra còn trong 6 giờ kể từ khi tạo đơn */
export const within6h = createdAtMs => {
  if (!createdAtMs) return false
  return (Date.now() - createdAtMs) < 6 * 3600 * 1000
}

/** @deprecated dùng within6h */
export const within12h = within6h

/** Tính thời gian còn lại (ms) trong vòng 6h */
export const timeLeftMs = createdAtMs => {
  if (!createdAtMs) return 0
  const left = 6 * 3600 * 1000 - (Date.now() - createdAtMs)
  return Math.max(0, left)
}

/** Format còn lại thành "Xh Ym" */
export const fmtTimeLeft = createdAtMs => {
  const ms = timeLeftMs(createdAtMs)
  if (ms <= 0) return '0 phút'
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  if (h > 0) return `${h}h ${m}m`
  return `${m} phút`
}
/**
 * Định dạng tiền theo chuẩn Việt Nam: 123123123 → "123.123.123đ"
 * Khác fmtCurrency ở chỗ dùng hậu tố "đ" thay vì "₫" và không có khoảng trắng —
 * đúng cách viết quen thuộc trên chứng từ kế toán trong nước.
 */
export const fmtVnd = v => {
  if (v == null || Number.isNaN(Number(v))) return '—'
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(v)) + 'đ'
}

/** Rút gọn số lớn cho card thống kê: 1234567890 → "1,23 tỷ" */
export const fmtVndShort = v => {
  const n = Number(v)
  if (v == null || Number.isNaN(n)) return '—'
  const abs = Math.abs(n)
  const nf = (x, d = 2) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: d }).format(x)
  if (abs >= 1e9) return `${nf(n / 1e9)} tỷ`
  if (abs >= 1e6) return `${nf(n / 1e6, 1)} tr`
  return fmtVnd(n)
}

export const labelPayment = m => {
  if (!m) return '—'
  switch (String(m).toUpperCase()) {
    case 'CASH': return 'Tiền mặt'
    case 'TRANSFER':
    case 'BANK_TRANSFER':
    case 'CARD':
    case 'MOMO':
    case 'VNPAY':
    case 'ZALOPAY': return 'Chuyển khoản'
    default: return m
  }
}

export const labelOrderSource = s => {
  if (!s) return '—'
  switch (String(s).toUpperCase()) {
    case 'TAKE_AWAY': return 'Mang đi'
    case 'DINE_IN':   return 'Tại chỗ'
    case 'OFFLINE':   return 'Tại quầy'
    case 'SHOPEE_FOOD': return 'ShopeeFood'
    case 'GRAB_FOOD':   return 'GrabFood'
    case 'XANH_SM':     return 'XanhSMFood'
    default: return s
  }
}

export const orderSourceBadge = s => {
  switch (String(s || '').toUpperCase()) {
    case 'TAKE_AWAY':   return 'bg-purple-100 text-purple-700'
    case 'DINE_IN':     return 'bg-blue-100 text-blue-700'
    case 'GRAB_FOOD':   return 'bg-green-100 text-green-700'
    case 'SHOPEE_FOOD': return 'bg-orange-100 text-orange-600'
    case 'XANH_SM':     return 'bg-cyan-100 text-cyan-700'
    case 'OFFLINE':     return 'bg-gray-100 text-gray-600'
    default:            return 'bg-gray-100 text-gray-500'
  }
}