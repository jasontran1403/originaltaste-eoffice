import { useState, useEffect, useCallback } from 'react'
import { listTasks, deletePersonalTask } from '../../services/taskApi'
import TaskCard from './TaskCard'
import TaskDetailModal from './TaskDetailModal'
import TaskForm from './TaskForm'
import Select from '../ui/Select'
import ProgressBar from '../ui/ProgressBar'
import { useToast } from '../ui/Toast'

const STATUS_OPTIONS = [
  { value: 'NOT_STARTED', label: 'Chưa bắt đầu' },
  { value: 'IN_PROGRESS', label: 'Đang xử lý' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
]

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Thấp' },
  { value: 'MEDIUM', label: 'Trung bình' },
  { value: 'HIGH', label: 'Cao' },
  { value: 'URGENT', label: 'Khẩn cấp' },
]

const TYPE_OPTIONS = [
  { value: 'ADMIN', label: 'Được giao' },
  { value: 'PERSONAL', label: 'Cá nhân' },
]

export default function UserTaskBoard() {
  const toast = useToast()

  const [tasks, setTasks] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)

  const [q, setQ] = useState('')
  const [status, setStatus] = useState(null)
  const [priority, setPriority] = useState(null)
  const [typeFilter, setTypeFilter] = useState(null)

  const [detailId, setDetailId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [editTask, setEditTask] = useState(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const params = { page, size: 50 }
      if (q) params.q = q
      if (status) params.status = status
      if (priority) params.priority = priority
      const res = await listTasks(params)
      if (res.data?.code === 900) {
        setTasks(res.data.data?.content || [])
        setTotal(res.data.data?.totalElements || 0)
      }
    } catch { toast.error('Lỗi tải task') }
    finally { setLoading(false) }
  }, [page, q, status, priority])

  useEffect(() => { load() }, [load])

  const [searchBuf, setSearchBuf] = useState('')
  useEffect(() => {
    const t = setTimeout(() => { setQ(searchBuf); setPage(0) }, 400)
    return () => clearTimeout(t)
  }, [searchBuf])

  // Filter by type client-side
  const filtered = typeFilter ? tasks.filter(t => t.taskType === typeFilter) : tasks

  // Quick stats
  const active = filtered.filter(t => t.status !== 'COMPLETED' && t.status !== 'CANCELLED')
  const overdue = active.filter(t => t.deadline && t.deadline < Date.now())
  const done = filtered.filter(t => t.status === 'COMPLETED')
  const personalCount = tasks.filter(t => t.taskType === 'PERSONAL').length
  const avgProgress = active.length ? Math.round(active.reduce((s, t) => s + (t.progress || 0), 0) / active.length) : 0

  const handleDeletePersonal = async (id) => {
    if (!confirm('Xóa task cá nhân này?')) return
    try {
      await deletePersonalTask(id)
      toast.success('Đã xóa')
      load()
    } catch { toast.error('Lỗi xóa') }
  }

  return (
    // ── LAYOUT ─────────────────────────────────────────────────────────
    // Bọc trong flex-col chiếm hết chiều cao <main> của AppLayout.
    // Các phần header (stats + filter) → shrink-0, giữ luôn hiển thị.
    // Phần grid task → flex-1 + overflow-y-auto, chỉ vùng này scroll.
    // min-h-0 bắt buộc trên child flex, không có nó overflow-y-auto sẽ vô hiệu.
    <div className="h-full flex flex-col min-h-0">
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5 shrink-0">
        <MiniStat icon="📋" label="Tổng" value={total} tone="blue" />
        <MiniStat icon="🔄" label="Đang làm" value={active.length} tone="indigo" />
        <MiniStat icon="✅" label="Hoàn thành" value={done.length} tone="emerald" />
        <MiniStat icon="🔴" label="Quá hạn" value={overdue.length} tone="red" />
        <MiniStat icon="📝" label="Cá nhân" value={personalCount} tone="violet" />
      </div>

      {/* Avg progress */}
      {active.length > 0 && (
        <div className="card p-3 mb-4 flex items-center gap-3 shrink-0">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 shrink-0">Tiến độ trung bình</span>
          <ProgressBar value={avgProgress} className="flex-1" />
        </div>
      )}

      {/* Filters + Create button */}
      <div className="flex flex-wrap gap-2 mb-4 shrink-0">
        <div className="relative flex-1 min-w-[180px]">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input value={searchBuf} onChange={e => setSearchBuf(e.target.value)} className="input pl-9" placeholder="Tìm task..." />
        </div>
        <Select value={status} onChange={v => { setStatus(v); setPage(0) }} options={STATUS_OPTIONS} placeholder="Trạng thái" clearable className="w-36" size="sm" />
        <Select value={priority} onChange={v => { setPriority(v); setPage(0) }} options={PRIORITY_OPTIONS} placeholder="Ưu tiên" clearable className="w-32" size="sm" />
        <Select value={typeFilter} onChange={setTypeFilter} options={TYPE_OPTIONS} placeholder="Loại" clearable className="w-28" size="sm" />
        <button onClick={() => { setEditTask(null); setShowForm(true) }} className="btn-primary shrink-0">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          Tạo task
        </button>
      </div>

      {/* Task grid — vùng CHỈ MÌNH nó scroll */}
      <div className="flex-1 min-h-0 overflow-y-auto -mr-2 pr-2">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card p-10 text-center">
            <div className="text-4xl mb-2">📭</div>
            <p className="text-gray-400 dark:text-gray-500 text-sm">
              {typeFilter === 'PERSONAL' ? 'Bạn chưa tạo task cá nhân nào' : 'Không có task nào'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-3">
            {filtered.map(t => (
              <TaskCard key={t.id} task={t} onClick={() => setDetailId(t.id)}
                showType onDelete={t.taskType === 'PERSONAL' ? () => handleDeletePersonal(t.id) : null}
                onEdit={t.taskType === 'PERSONAL' ? () => { setEditTask(t); setShowForm(true) } : null}
              />
            ))}
          </div>
        )}
      </div>

      {detailId && <TaskDetailModal taskId={detailId} onClose={() => setDetailId(null)} onRefresh={load} />}
      {showForm && <TaskForm task={editTask} onClose={() => setShowForm(false)} onSaved={load} isPersonal />}
    </div>
  )
}

function MiniStat({ icon, label, value, tone }) {
  const colors = {
    blue: 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800',
    indigo: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
    emerald: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
    red: 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800',
    violet: 'bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800',
  }
  return (
    <div className={`rounded-xl border p-3 ${colors[tone] || colors.blue}`}>
      <div className="flex items-center gap-1.5 mb-1">
        <span className="text-base">{icon}</span>
        <span className="text-[10px] font-semibold opacity-80">{label}</span>
      </div>
      <p className="text-xl font-bold tabular-nums">{value}</p>
    </div>
  )
}