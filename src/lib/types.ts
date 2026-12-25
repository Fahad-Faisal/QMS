export type UserRole = 'ADMIN' | 'MODERATOR' | 'STUDENT'
export type ShiftType = 'SHIFT_1' | 'SHIFT_2'
export type Gender = 'MALE' | 'FEMALE' | 'OTHER'
export type QueueStatus = 'OPEN' | 'ACTIVE' | 'PAUSED' | 'COMPLETED'
export type EntryStatus = 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED'
export type CheckInMethod = 'QR' | 'MANUAL' | 'ADMIN'

export interface UserSummary {
  id: string
  rollNo: string
  name: string
  fatherName?: string | null
  phone: string
  email: string | null
  avatarUrl: string | null
  gender: Gender
  shift: ShiftType
  role: UserRole
  isActive?: boolean
}

export interface QueueEntryDTO {
  id: string
  queueId: string
  studentId: string
  serialNo: number
  status: EntryStatus
  checkInMethod: CheckInMethod
  checkedInAt: string
  turnStartedAt: string | null
  turnEndedAt: string | null
  pausedAt: string | null
  pausedSeconds: number
  allocatedSeconds: number
  durationSeconds: number | null
  overtimeSeconds: number | null
  notifiedAt: string | null
  notifyMessage: string | null
  notes: string | null
  student: {
    id: string
    rollNo: string
    name: string
    phone: string
    avatarUrl: string | null
    gender: Gender
    shift: ShiftType
    role: UserRole
  }
}

export interface TurnAlertDTO {
  id: string
  queueId: string
  entryId: string
  studentId: string
  positionAhead: number
  message: string
  acknowledged: boolean
  createdAt: string
  student?: {
    id: string
    rollNo: string
    name: string
  }
}

export interface QueueSessionDTO {
  id: string
  date: string
  title: string
  shift: ShiftType | null
  startTime: string
  estimatedEndTime: string
  minutesPerTurn: number
  qrToken: string
  status: QueueStatus
  createdAt: string
  entries: QueueEntryDTO[]
  alerts: TurnAlertDTO[]
}

export function formatDuration(totalSeconds: number, signed = false): string {
  const isNeg = totalSeconds < 0
  const abs = Math.abs(Math.round(totalSeconds))
  const mins = Math.floor(abs / 60)
  const secs = abs % 60
  const body = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  if (isNeg) return `-${body}`
  if (signed && totalSeconds > 0) return `+${body}`
  return body
}

export function formatShiftLabel(shift: ShiftType | null | undefined): string {
  if (shift === 'SHIFT_1') return 'Shift 1 (Morning · 25)'
  if (shift === 'SHIFT_2') return 'Shift 2 (Afternoon · 25)'
  return 'All Shifts (50)'
}

export function formatShortShift(shift: ShiftType | null | undefined): string {
  if (shift === 'SHIFT_1') return 'Shift 1'
  if (shift === 'SHIFT_2') return 'Shift 2'
  return 'Combined'
}

export function formatClockTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatShortClock(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
