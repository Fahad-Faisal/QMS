import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getDefaultUserPassword, requireAdmin } from '@/lib/auth'
import type { Gender, ShiftType } from '@prisma/client'

interface ParsedRow {
  rollNo: string
  name: string
  fatherName: string | null
  phone: string
  email: string | null
  gender: Gender
  shift: ShiftType
  avatarUrl: string
}

function normalizeShift(raw: unknown): ShiftType {
  const s = String(raw || '').trim().toUpperCase()
  if (s.includes('2') || s.includes('AFTERNOON') || s.includes('EVENING') || s === 'B') {
    return 'SHIFT_2'
  }
  return 'SHIFT_1'
}

function normalizeGender(raw: unknown): Gender {
  const g = String(raw || '').trim().toUpperCase()
  if (g.startsWith('F') || g === 'GIRL' || g === 'WOMAN') return 'FEMALE'
  if (g.startsWith('O')) return 'OTHER'
  return 'MALE'
}

function pickField(row: Record<string, unknown>, keys: string[]): string {
  for (const k of Object.keys(row)) {
    const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (keys.includes(clean)) {
      return String(row[k] ?? '').trim()
    }
  }
  return ''
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file')
    const dryRun = formData.get('dryRun') === 'true'

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'Excel/CSV file is required.' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const sheetName = workbook.SheetNames[0]
    if (!sheetName) {
      return NextResponse.json({ error: 'Spreadsheet has no sheets.' }, { status: 400 })
    }

    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
      defval: '',
    })

    if (rawRows.length === 0) {
      return NextResponse.json({ error: 'Spreadsheet contains no data rows.' }, { status: 400 })
    }

    const parsed: ParsedRow[] = []
    const errors: Array<{ row: number; reason: string }> = []

    rawRows.forEach((raw, idx) => {
      const rowNum = idx + 2
      const rollNo = pickField(raw, ['rollno', 'roll', 'rollnumber', 'studentid', 'id']).toUpperCase()
      const name = pickField(raw, ['name', 'fullname', 'studentname'])
      const fatherName = pickField(raw, ['fathername', 'fathersname', 'father']) || null
      const phone = pickField(raw, ['phone', 'phoneno', 'phonenumber', 'mobile', 'mobilenumber', 'contact'])
      const emailRaw = pickField(raw, ['email', 'gmail', 'googleemail', 'mail'])
      const shiftRaw = pickField(raw, ['shift', 'batchshift', 'session', 'slot'])
      const genderRaw = pickField(raw, ['gender', 'sex'])
      const avatarRaw = pickField(raw, ['avatar', 'avatarurl', 'photo', 'image'])

      if (!rollNo || !name || !phone) {
        errors.push({
          row: rowNum,
          reason: `Missing required column(s): ${!rollNo ? 'Roll No ' : ''}${!name ? 'Name ' : ''}${!phone ? 'Phone' : ''}`.trim(),
        })
        return
      }

      const gender = normalizeGender(genderRaw)
      const shift = normalizeShift(shiftRaw)
      const email = emailRaw ? emailRaw.toLowerCase() : null
      const avatarUrl =
        avatarRaw ||
        `/api/avatar?roll=${encodeURIComponent(rollNo)}&name=${encodeURIComponent(name)}&gender=${gender}`

      parsed.push({
        rollNo,
        name,
        fatherName,
        phone,
        email,
        gender,
        shift,
        avatarUrl,
      })
    })

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        totalRows: rawRows.length,
        validCount: parsed.length,
        errorCount: errors.length,
        preview: parsed.slice(0, 15),
        errors,
      })
    }

    const defaultPasswordHash = await bcrypt.hash(getDefaultUserPassword(), 10)
    let createdCount = 0
    let updatedCount = 0

    await prisma.$transaction(async (tx) => {
      for (const item of parsed) {
        const existing = await tx.user.findUnique({ where: { rollNo: item.rollNo } })
        if (existing) {
          await tx.user.update({
            where: { id: existing.id },
            data: {
              name: item.name,
              fatherName: item.fatherName ?? existing.fatherName,
              phone: item.phone,
              email: item.email ?? existing.email,
              gender: item.gender,
              shift: item.shift,
              avatarUrl: item.avatarUrl,
              passwordHash: existing.passwordHash ?? defaultPasswordHash,
            },
          })
          updatedCount++
        } else {
          await tx.user.create({
            data: {
              rollNo: item.rollNo,
              name: item.name,
              fatherName: item.fatherName,
              phone: item.phone,
              email: item.email,
              gender: item.gender,
              shift: item.shift,
              avatarUrl: item.avatarUrl,
              role: 'STUDENT',
              passwordHash: defaultPasswordHash,
              isActive: true,
            },
          })
          createdCount++
        }
      }
    })

    return NextResponse.json({
      ok: true,
      createdCount,
      updatedCount,
      errorCount: errors.length,
      errors,
    })
  } catch (err) {
    console.error('POST /api/students/import error:', err)
    return NextResponse.json({ error: 'Failed to import Excel file.' }, { status: 500 })
  }
}
