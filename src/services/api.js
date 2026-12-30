import axios from 'axios'
import { readToken, wipeAuth } from '../hooks/useAuth'

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:9009'

const api = axios.create({
  baseURL: BASE,
  headers: { 'Content-Type': 'application/json' }
})

const AUTH_ERROR_CODES = [901, 902, 923, 924]
const SESSION_EXPIRED_DELAY = 3000
let expiredHandled = false

function handleSessionExpired(message) {
  if (expiredHandled) return
  expiredHandled = true
  import('../components/ui/Toast').then(({ toastStatic }) => {
    // fallback: use alert if toast not available
  }).catch(() => {})
  alert(message || 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.')
  setTimeout(() => { wipeAuth(); window.location.href = '/login' }, SESSION_EXPIRED_DELAY)
}

/**
 * BE trả responseType=blob. Khi ký thành công blob là PDF; khi lỗi, BE
 * có thể trả JSON (vẫn dạng blob) với body { code, message, ... }.
 * Hàm này đọc blob, nếu không phải PDF thì bóc message và ném exception.
 */
async function assertPdfBlob(blob) {
  if (!blob || blob.size === 0) {
    throw new Error('Server trả về file rỗng')
  }

  // Content-type trả về từ BE: application/pdf khi OK, application/json khi lỗi
  const type = (blob.type || '').toLowerCase()
  if (type.includes('pdf')) return

  // Thử đọc như JSON (BE trả 200 + JSON lỗi dạng {code, message})
  if (type.includes('json') || type.includes('text')) {
    try {
      const text = await blob.text()
      try {
        const obj = JSON.parse(text)
        throw new Error(obj.message || obj.error || text || 'Ký số thất bại')
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.message) throw parseErr
        throw new Error(text || 'Ký số thất bại')
      }
    } catch (e) {
      if (e instanceof Error) throw e
      throw new Error('Ký số thất bại')
    }
  }

  // Fallback: không rõ MIME nhưng cũng không phải PDF → thử peek 4 byte đầu
  const buf = await blob.slice(0, 5).arrayBuffer()
  const header = String.fromCharCode(...new Uint8Array(buf))
  if (header.startsWith('%PDF-')) return

  throw new Error(`Phản hồi không phải PDF (type=${type || 'unknown'})`)
}

export const signPdf = async ({ file, zones, pin }) => {
  const form = new FormData()
  form.append('file', file)
  form.append('zones', JSON.stringify({ zones }))

  const res = await api.post('/api/tools/sign', form, {
    responseType: 'blob',
    timeout: 5 * 60 * 1000,
    headers: { 'X-Token-Pin': pin },   // PIN chỉ nằm trong header, không log
  })

  await assertPdfBlob(res.data)

  const cd = res.headers['content-disposition'] || ''
  const match = cd.match(/filename[^;=\n]*=\s*(?:["']?)([^"'\n;]+)/i)
  return {
    blobUrl: URL.createObjectURL(res.data),
    filename: match?.[1] || `signed_${Date.now()}.pdf`,
  }
}


const isExempt = url => {
  const u = url || ''
  return u.startsWith('/api/public/') || u.startsWith('/api/auth/')
}

api.interceptors.request.use(cfg => {
  const token = readToken()
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  if (typeof FormData !== 'undefined' && cfg.data instanceof FormData) {
    delete cfg.headers['Content-Type']
    delete cfg.headers['content-type']
  }
  return cfg
})

api.interceptors.response.use(
  res => {
    const code = res.data?.code
    if (AUTH_ERROR_CODES.includes(code) && !isExempt(res.config?.url)) handleSessionExpired(res.data?.message)
    return res
  },
  err => {
    const status = err.response?.status
    if ((status === 401 || status === 403) && !isExempt(err.config?.url)) handleSessionExpired(err.response?.data?.message)
    return Promise.reject(err)
  }
)

export const login = (username, password) => {
  expiredHandled = false
  return api.post('/api/auth/login', { username, password })
}

export default api

// ─── POS/Einvoice endpoints (accountant) ─────────────────────────
const dateParams = (fromDate, toDate, date) => {
  if (fromDate && toDate && fromDate !== toDate) return { fromDate, toDate }
  if (fromDate) return { date: fromDate }
  if (date) return { date }
  return {}
}

export const getInvoiceOrders = (date, page = 0, size = 50, fromDate, toDate, storeId) => {
  const params = { page, size, ...dateParams(fromDate, toDate, date) }
  if (storeId) params.storeId = storeId
  return api.get('/api/pos/einvoice/orders', { params })
}

export const getStores = () => api.get('/api/pos/einvoice/stores')

export const exportPosOrders = (fromDate, toDate, storeId) => {
  const params = { ...dateParams(fromDate, toDate) }
  if (storeId) params.storeId = storeId
  return api.get('/api/pos/einvoice/orders/export', { params, responseType: 'blob' })
}

// ─── Cửa hàng hóa đơn (einvoice_store) ───────────────────────────
// Mapping 1 ký hiệu Viettel ↔ 1 địa điểm kinh doanh.
export const getEInvoiceBusinessLocations = (activeOnly = true) =>
  api.get(`/api/pos/einvoice/business-locations?activeOnly=${activeOnly}`)
export const createEInvoiceBusinessLocation = data =>
  api.post('/api/pos/einvoice/business-locations', data)
export const updateEInvoiceBusinessLocation = (id, data) =>
  api.put(`/api/pos/einvoice/business-locations/${id}`, data)
export const deleteEInvoiceBusinessLocation = id =>
  api.delete(`/api/pos/einvoice/business-locations/${id}`)

export const getSaleInvoiceOrders = (page = 0, size = 50, fromDate, toDate, type, q) => {
  const params = { page, size, ...dateParams(fromDate, toDate) }
  if (type) params.type = type
  if (q) params.q = q
  return api.get('/api/pos/einvoice/sale/orders', { params })
}

export const getSaleOrderTypes = () => api.get('/api/pos/einvoice/sale/types')

export const updateSaleInvoiceInfo = (orderCode, data) => api.put(`/api/pos/einvoice/sale/${orderCode}/invoice-info`, data)
export const getSaleInvoiceQr = orderCode => api.get(`/api/pos/einvoice/sale/${orderCode}/invoice-qr`)
export const previewSaleInvoice = (orderCode, buyerInfo = null) => api.post(`/api/pos/einvoice/sale/preview/${orderCode}`, buyerInfo ?? {})
export const issueSaleInvoice = (orderCode, buyerInfo = null) => api.post(`/api/pos/einvoice/sale/issue/${orderCode}`, buyerInfo ?? {})
// 2026-12-18: Đồng bộ HĐ đã phát hành (Cách A) — quét đơn có transactionUuid.
export const reconcileSaleInvoices = () => api.post('/api/pos/einvoice/sale/reconcile')
export const sendSaleInvoiceToCqt = orderCode => api.post(`/api/pos/einvoice/sale/${orderCode}/send-cqt`, {})
export const createDraftInvoice = (orderCode, buyerInfo) => api.post(`/api/pos/einvoice/draft/${orderCode}`, buyerInfo ?? {})
// Retail giờ nhận optional body { storeCode, storeName } — BE bỏ qua các field khác.
export const issueRetailInvoice = (orderCode, storeCtx = null) =>
  api.post(`/api/pos/einvoice/retail/${orderCode}`, storeCtx ?? {})
export const issueBusinessInvoice = (orderCode, buyerInfo) => api.post(`/api/pos/einvoice/business/${orderCode}`, buyerInfo)
export const previewInvoice = (orderCode, buyerInfo = null) => api.post(`/api/pos/einvoice/preview/${orderCode}`, buyerInfo ?? {})
export const sendInvoiceToCqt = orderCode => api.post(`/api/pos/einvoice/${orderCode}/send-cqt`, {})

// 2026-12-30 (Phase #3) — Pool phát hành dùng chung POS + sỉ/lẻ.
export const getIssuePool = () => api.get('/api/pos/einvoice/issue-pool')
// Base URL dùng cho WebSocket (SockJS) ở component pool.
export const WS_BASE = BASE

// 2026-12-30 (Phase #4) — Xóa đơn đã đồng bộ (CHỈ POS). BE chặn nếu đã phát hành.
export const deleteSyncedOrder = orderCode =>
  api.delete(`/api/pos/einvoice/synced-order/${orderCode}`)

// ─── Hóa đơn tặng (gift invoice) cho đơn POS ───
export const previewGiftInvoice = (orderCode, buyerInfo = null) => api.post(`/api/pos/einvoice/gift/preview/${orderCode}`, buyerInfo ?? {})
export const issueGiftInvoice   = (orderCode, buyerInfo = null) => api.post(`/api/pos/einvoice/gift/issue/${orderCode}`,   buyerInfo ?? {})
export const sendGiftInvoiceToCqt = orderCode => api.post(`/api/pos/einvoice/gift/${orderCode}/send-cqt`, {})
export const sendInvoiceMail = (orderId, email) =>
  api.post(`/api/pos/einvoice/orders/${orderId}/send-mail`, { email })

export const sendSaleInvoiceMail = (orderCode, email) =>
  api.post(`/api/pos/einvoice/sale/${orderCode}/send-mail`, { email })

export const getInvoicePdf = async (invoiceNo) => {
  const response = await api.get(`/api/pos/einvoice/${invoiceNo}/pdf`, { responseType: 'blob' })
  const blob = new Blob([response.data], { type: 'application/pdf' })
  return URL.createObjectURL(blob)
}
export const getPdfUrl = invoiceNo => `${BASE}/api/pos/einvoice/${invoiceNo}/pdf`

export const mediaUrl = path => {
  if (!path) return ''
  return /^https?:\/\//.test(path) ? path : BASE + path
}

export const getExternalCredential = (platform = 'GRAB_FOOD') =>
  api.get(`/api/pos/external-orders/credential/${platform}/status`)

// Cập nhật cookie cho 1 sàn.
export const setExternalCredential = (platform = 'GRAB_FOOD', cookie) =>
  api.put(`/api/pos/external-orders/credential/${platform}`, { cookie })

// 2026-12-18: Chạy TAY việc tự lấy cookie Grab (Playwright) để test — không chờ 02:00.
export const runExternalAutoLogin = (platform = 'GRAB_FOOD') =>
  api.post(`/api/pos/external-orders/credential/${platform}/auto-login`)