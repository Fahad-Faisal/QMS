'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { AppShell } from '@/components/AppShell'
import {
  formatShortShift,
  type Gender,
  type ShiftType,
  type UserRole,
  type UserSummary,
} from '@/lib/types'

interface StudentStats {
  total: number
  students: number
  shift1: number
  shift2: number
  female: number
  male: number
  moderators?: number
}

interface PreviewImportRow {
  rollNo: string
  name: string
  phone: string
  email: string | null
  gender: Gender
  shift: ShiftType
}

export default function StudentsPage() {
  const [user, setUser] = useState<UserSummary | null>(null)
  const [students, setStudents] = useState<UserSummary[]>([])
  const [stats, setStats] = useState<StudentStats>({
    total: 0,
    students: 0,
    shift1: 0,
    shift2: 0,
    female: 0,
    male: 0,
    moderators: 0,
  })
  const [search, setSearch] = useState('')
  const [shiftFilter, setShiftFilter] = useState<ShiftType | 'ALL'>('ALL')
  const [genderFilter, setGenderFilter] = useState<Gender | 'ALL'>('ALL')
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null)

  // Add/Edit Student Modal
  const [editingStudent, setEditingStudent] = useState<UserSummary | null>(null)
  const [showStudentModal, setShowStudentModal] = useState(false)
  const [fRoll, setFRoll] = useState('')
  const [fName, setFName] = useState('')
  const [fFatherName, setFFatherName] = useState('')
  const [fPhone, setFPhone] = useState('')
  const [fEmail, setFEmail] = useState('')
  const [fShift, setFShift] = useState<ShiftType>('SHIFT_1')
  const [fGender, setFGender] = useState<Gender>('MALE')
  const [fRole, setFRole] = useState<UserRole>('STUDENT')
  const [fAvatar, setFAvatar] = useState('')
  const [saving, setSaving] = useState(false)

  // Excel Import Modal
  const [showImportModal, setShowImportModal] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [previewRows, setPreviewRows] = useState<PreviewImportRow[]>([])
  const [importErrors, setImportErrors] = useState<Array<{ row: number; reason: string }>>([])
  const [previewStats, setPreviewStats] = useState<{ totalRows: number; validCount: number } | null>(null)
  const [importing, setImporting] = useState(false)

  const isAdmin = user?.role === 'ADMIN'

  function showToast(msg: string, error = false) {
    setToast({ msg, error })
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev))
    }, 3600)
  }

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => {})
  }, [])

  const loadStudents = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('q', search.trim())
      if (shiftFilter !== 'ALL') params.set('shift', shiftFilter)
      if (genderFilter !== 'ALL') params.set('gender', genderFilter)

      const res = await fetch(`/api/students?${params.toString()}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setStudents(data.users || [])
      if (data.stats) setStats(data.stats)
    } finally {
      setLoading(false)
    }
  }, [search, shiftFilter, genderFilter])

  useEffect(() => {
    const t = window.setTimeout(loadStudents, 180)
    return () => window.clearTimeout(t)
  }, [loadStudents])

  function openAddModal() {
    setEditingStudent(null)
    setFRoll('')
    setFName('')
    setFFatherName('')
    setFPhone('')
    setFEmail('')
    setFShift('SHIFT_1')
    setFGender('MALE')
    setFRole('STUDENT')
    setFAvatar('')
    setShowStudentModal(true)
  }

  function openEditModal(s: UserSummary) {
    setEditingStudent(s)
    setFRoll(s.rollNo)
    setFName(s.name)
    setFFatherName(s.fatherName || '')
    setFPhone(s.phone)
    setFEmail(s.email || '')
    setFShift(s.shift)
    setFGender(s.gender)
    setFRole(s.role)
    setFAvatar(s.avatarUrl || '')
    setShowStudentModal(true)
  }

  async function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        rollNo: fRoll.trim().toUpperCase(),
        name: fName.trim(),
        fatherName: fFatherName.trim() || null,
        phone: fPhone.trim(),
        email: fEmail.trim() || null,
        shift: fShift,
        gender: fGender,
        role: editingStudent?.role === 'ADMIN' ? 'ADMIN' : fRole,
        avatarUrl: fAvatar.trim() || null,
      }

      const res = editingStudent
        ? await fetch(`/api/students/${editingStudent.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/students', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })

      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Could not save student', true)
      } else {
        setShowStudentModal(false)
        await loadStudents()
        showToast(editingStudent ? 'Student updated!' : 'Student added to roster!')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteStudent(s: UserSummary) {
    if (!window.confirm(`Delete ${s.name} (${s.rollNo}) from roster?`)) return
    const res = await fetch(`/api/students/${s.id}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) {
      showToast(data.error || 'Delete failed', true)
    } else {
      await loadStudents()
      showToast(`Removed ${s.rollNo}`)
    }
  }

  async function handleFileSelect(file: File | null) {
    setImportFile(file)
    setPreviewRows([])
    setImportErrors([])
    setPreviewStats(null)
    if (!file) return

    const form = new FormData()
    form.append('file', file)
    form.append('dryRun', 'true')

    setImporting(true)
    try {
      const res = await fetch('/api/students/import', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Failed to read Excel file', true)
      } else {
        setPreviewRows(data.preview || [])
        setImportErrors(data.errors || [])
        setPreviewStats({ totalRows: data.totalRows, validCount: data.validCount })
      }
    } finally {
      setImporting(false)
    }
  }

  async function handleConfirmImport() {
    if (!importFile) return
    const form = new FormData()
    form.append('file', importFile)
    form.append('dryRun', 'false')

    setImporting(true)
    try {
      const res = await fetch('/api/students/import', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Import failed', true)
      } else {
        setShowImportModal(false)
        setImportFile(null)
        setPreviewRows([])
        await loadStudents()
        showToast(`Imported ${data.createdCount} new & updated ${data.updatedCount} students!`)
      }
    } finally {
      setImporting(false)
    }
  }

  return (
    <AppShell user={user}>
      <div className="section-header">
        <div>
          <h1 className="page-title">Batch Roster &amp; Shifts</h1>
          <p className="page-subtitle">
            50 driving students across 2 shifts (25 each) · Attach Google Gmail for passwordless OAuth
          </p>
        </div>

        {isAdmin && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowImportModal(true)}
            >
              <FileSpreadsheet size={15} />
              <span>Import Excel</span>
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>
              <Plus size={15} />
              <span>Add Student</span>
            </button>
          </div>
        )}
      </div>

      {/* Batch Breakdown */}
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-label">Total Students</div>
          <div className="stat-value mono">{stats.students}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Shift 1 (Morning)</div>
          <div className="stat-value mono">{stats.shift1} / 25</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Shift 2 (Afternoon)</div>
          <div className="stat-value mono">{stats.shift2} / 25</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Boys / Girls Ratio</div>
          <div className="stat-value mono" style={{ fontSize: '1.2rem', marginTop: 6 }}>
            {stats.male}M · {stats.female}F
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <div className="search-box">
            <Search size={16} />
            <input
              className="input"
              type="search"
              placeholder="Search by name, roll no, phone, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select"
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value as ShiftType | 'ALL')}
            aria-label="Filter by shift"
          >
            <option value="ALL">All Shifts</option>
            <option value="SHIFT_1">Shift 1 (Morning · 25)</option>
            <option value="SHIFT_2">Shift 2 (Afternoon · 25)</option>
          </select>

          <select
            className="select"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value as Gender | 'ALL')}
            aria-label="Filter by gender"
          >
            <option value="ALL">All Genders</option>
            <option value="MALE">Boys (Male)</option>
            <option value="FEMALE">Girls (Female)</option>
          </select>
        </div>
      </div>

      {/* Roster Table */}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Roll No</th>
              <th>Student</th>
              <th>Shift</th>
              <th>Gender</th>
              <th>Phone</th>
              {isAdmin && <th>Google OAuth Email</th>}
              <th>Role</th>
              {isAdmin && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 6} style={{ textAlign: 'center', padding: 32, color: 'var(--ink-muted)' }}>
                  Loading batch roster...
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 6} style={{ textAlign: 'center', padding: 32, color: 'var(--ink-muted)' }}>
                  No students match your search.
                </td>
              </tr>
            ) : (
              students.map((s) => (
                <tr key={s.id}>
                  <td className="mono" style={{ fontWeight: 700 }}>
                    {s.rollNo}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img
                        className="avatar-md"
                        style={{ width: 36, height: 36, borderRadius: 10 }}
                        src={
                          s.avatarUrl ||
                          `/api/avatar?roll=${encodeURIComponent(s.rollNo)}&name=${encodeURIComponent(s.name)}`
                        }
                        alt={s.name}
                      />
                      <div>
                        <div style={{ fontWeight: 700 }}>{s.name}</div>
                        {s.fatherName && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                            S/O: {s.fatherName}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${s.shift === 'SHIFT_1' ? 'badge-blue' : 'badge-amber'}`}>
                      {formatShortShift(s.shift)}
                    </span>
                  </td>
                  <td>{s.gender === 'FEMALE' ? 'Girl (F)' : s.gender === 'MALE' ? 'Boy (M)' : 'Other'}</td>
                  <td className="mono" style={{ fontSize: '0.82rem' }}>
                    {s.phone}
                  </td>
                  {isAdmin && (
                    <td style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                      {s.email || '—'}
                    </td>
                  )}
                  <td>
                    {s.role === 'ADMIN' ? (
                      <span className="badge badge-emerald">
                        <ShieldCheck size={12} /> Admin
                      </span>
                    ) : s.role === 'MODERATOR' ? (
                      <span className="badge badge-blue">
                        <Shield size={12} /> Moderator
                      </span>
                    ) : (
                      <span className="badge badge-slate">Student</span>
                    )}
                  </td>
                  {isAdmin && (
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openEditModal(s)}
                          title="Edit student / attach Gmail / change role"
                        >
                          <Edit3 size={13} />
                        </button>
                        {s.role !== 'ADMIN' && (
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              s.role === 'MODERATOR' ? 'btn-primary' : 'btn-outline'
                            }`}
                            onClick={async () => {
                              const nextRole: UserRole =
                                s.role === 'MODERATOR' ? 'STUDENT' : 'MODERATOR'
                              const res = await fetch(`/api/students/${s.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ role: nextRole }),
                              })
                              if (res.ok) {
                                await loadStudents()
                                showToast(
                                  nextRole === 'MODERATOR'
                                    ? `${s.name} assigned as Queue Moderator!`
                                    : `${s.name} returned to Student viewer`
                                )
                              } else {
                                showToast('Could not update role', true)
                              }
                            }}
                            title={
                              s.role === 'MODERATOR'
                                ? 'Revoke Moderator role'
                                : 'Assign as Queue Moderator'
                            }
                          >
                            <Shield size={13} />
                            <span>{s.role === 'MODERATOR' ? 'Mod' : 'Make Mod'}</span>
                          </button>
                        )}
                        {s.role !== 'ADMIN' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeleteStudent(s)}
                            title="Delete student"
                          >
                            <Trash2 size={13} color="#dc2626" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Student Modal */}
      {showStudentModal && (
        <div className="modal-backdrop" onClick={() => setShowStudentModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: 14 }}>
              {editingStudent ? `Edit ${editingStudent.rollNo}` : 'Add New Student'}
            </h2>
            <form onSubmit={handleSaveStudent} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="grid-2">
                <div className="field">
                  <label className="label">Roll No</label>
                  <input
                    className="input mono"
                    placeholder="205"
                    value={fRoll}
                    onChange={(e) => setFRoll(e.target.value.toUpperCase())}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Phone Number</label>
                  <input
                    className="input mono"
                    placeholder="01712345678"
                    value={fPhone}
                    onChange={(e) => setFPhone(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="label">Full Name</label>
                  <input
                    className="input"
                    placeholder="Student full name"
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Father Name</label>
                  <input
                    className="input"
                    placeholder="Father's name"
                    value={fFatherName}
                    onChange={(e) => setFFatherName(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label className="label">Google Gmail (for Passwordless Google OAuth Login)</label>
                <input
                  className="input"
                  type="email"
                  placeholder="student@gmail.com"
                  value={fEmail}
                  onChange={(e) => setFEmail(e.target.value)}
                />
              </div>
              <div className="grid-3">
                <div className="field">
                  <label className="label">Shift</label>
                  <select
                    className="select"
                    value={fShift}
                    onChange={(e) => setFShift(e.target.value as ShiftType)}
                  >
                    <option value="SHIFT_1">Shift 1 (Morning · 25)</option>
                    <option value="SHIFT_2">Shift 2 (Afternoon · 25)</option>
                  </select>
                </div>
                <div className="field">
                  <label className="label">Gender</label>
                  <select
                    className="select"
                    value={fGender}
                    onChange={(e) => setFGender(e.target.value as Gender)}
                  >
                    <option value="MALE">Male (Boy)</option>
                    <option value="FEMALE">Female (Girl)</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                {editingStudent?.role !== 'ADMIN' && (
                  <div className="field">
                    <label className="label">Queue Access Role</label>
                    <select
                      className="select"
                      value={fRole}
                      onChange={(e) => setFRole(e.target.value as UserRole)}
                    >
                      <option value="STUDENT">Student (Viewer)</option>
                      <option value="MODERATOR">Moderator (Manage Queue)</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="field">
                <label className="label">Avatar URL (Optional — auto-generated if empty)</label>
                <input
                  className="input"
                  placeholder="https://..."
                  value={fAvatar}
                  onChange={(e) => setFAvatar(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowStudentModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {showImportModal && (
        <div className="modal-backdrop" onClick={() => setShowImportModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileSpreadsheet size={20} color="#059669" />
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Import Students from Excel</h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => window.location.assign('/api/students/template')}
              >
                <Download size={14} />
                <span>Download .xlsx Template</span>
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              Upload an <span className="mono">.xlsx</span>, <span className="mono">.xls</span>, or{' '}
              <span className="mono">.csv</span> sheet with columns:{' '}
              <strong>Roll No</strong>, <strong>Name</strong>, <strong>Phone</strong>, and optional{' '}
              <strong>Email</strong>, <strong>Shift</strong>, <strong>Gender</strong>, <strong>Avatar URL</strong>.
            </p>

            <label
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
                padding: 24,
                borderRadius: 14,
                border: '2px dashed var(--border-strong)',
                background: 'var(--surface-muted)',
                cursor: 'pointer',
                marginBottom: 14,
              }}
            >
              <Upload size={24} color="#1d4ed8" />
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {importFile ? importFile.name : 'Choose Excel (.xlsx / .csv) file'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
              />
            </label>

            {previewStats && (
              <div style={{ marginBottom: 12 }}>
                <span className="badge badge-emerald">
                  Valid rows ready: {previewStats.validCount} / {previewStats.totalRows}
                </span>
                {importErrors.length > 0 && (
                  <span className="badge badge-crimson" style={{ marginLeft: 8 }}>
                    Skipped errors: {importErrors.length}
                  </span>
                )}
              </div>
            )}

            {previewRows.length > 0 && (
              <div className="table-wrap" style={{ maxHeight: 220, overflowY: 'auto', marginBottom: 14 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Roll</th>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Shift</th>
                      <th>Gender</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((r) => (
                      <tr key={r.rollNo}>
                        <td className="mono">{r.rollNo}</td>
                        <td>{r.name}</td>
                        <td className="mono">{r.phone}</td>
                        <td>{formatShortShift(r.shift)}</td>
                        <td>{r.gender}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-outline" onClick={() => setShowImportModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-emerald"
                disabled={!importFile || !previewStats?.validCount || importing}
                onClick={handleConfirmImport}
              >
                {importing ? 'Importing...' : `Import ${previewStats?.validCount || 0} Students`}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.error ? 'error' : ''}`} role="alert">
          {toast.msg}
        </div>
      )}
    </AppShell>
  )
}
