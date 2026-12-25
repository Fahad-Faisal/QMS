import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getCurrentUser, getDefaultUserPassword, requireAdmin } from '@/lib/auth'
import type { Gender, ShiftType, UserRole } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    const isAdmin = currentUser?.role === 'ADMIN'

    const { searchParams } = new URL(request.url)
    const q = searchParams.get('q')?.trim()
    const shift = searchParams.get('shift') as ShiftType | null
    const gender = searchParams.get('gender') as Gender | null
    const role = searchParams.get('role') as UserRole | null

    const where: Record<string, unknown> = {}
    if (shift === 'SHIFT_1' || shift === 'SHIFT_2') where.shift = shift
    if (gender === 'MALE' || gender === 'FEMALE' || gender === 'OTHER') where.gender = gender
    if (role === 'ADMIN' || role === 'STUDENT') where.role = role

    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { fatherName: { contains: q, mode: 'insensitive' } },
        { rollNo: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ]
    }

    const users = await prisma.user.findMany({
      where,
      orderBy: [{ role: 'asc' }, { rollNo: 'asc' }],
      select: {
        id: true,
        rollNo: true,
        name: true,
        fatherName: true,
        phone: true,
        email: true,
        avatarUrl: true,
        gender: true,
        shift: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    })

    const sanitized = users.map((u) => ({
      ...u,
      phone:
        isAdmin || currentUser?.id === u.id
          ? u.phone
          : u.phone.replace(/(\+?\d{3})\d+(\d{3})/, '$1••••$2'),
      email: isAdmin || currentUser?.id === u.id ? u.email : null,
    }))

    const stats = {
      total: users.length,
      students: users.filter((u) => u.role !== 'ADMIN').length,
      shift1: users.filter((u) => u.role !== 'ADMIN' && u.shift === 'SHIFT_1').length,
      shift2: users.filter((u) => u.role !== 'ADMIN' && u.shift === 'SHIFT_2').length,
      female: users.filter((u) => u.role !== 'ADMIN' && u.gender === 'FEMALE').length,
      male: users.filter((u) => u.role !== 'ADMIN' && u.gender === 'MALE').length,
      moderators: users.filter((u) => u.role === 'MODERATOR').length,
    }

    return NextResponse.json({ users: sanitized, stats })
  } catch (err) {
    console.error('GET /api/students error:', err)
    return NextResponse.json({ error: 'Failed to load students.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as {
      rollNo?: string
      name?: string
      fatherName?: string | null
      phone?: string
      email?: string | null
      avatarUrl?: string | null
      gender?: Gender
      shift?: ShiftType
      role?: UserRole
    }

    const rollNo = (body.rollNo || '').trim().toUpperCase()
    const name = (body.name || '').trim()
    const phone = (body.phone || '').trim()

    if (!rollNo || !name || !phone) {
      return NextResponse.json(
        { error: 'Roll No, Name, and Phone number are required.' },
        { status: 400 }
      )
    }

    const gender: Gender =
      body.gender === 'FEMALE' || body.gender === 'OTHER' ? body.gender : 'MALE'
    const shift: ShiftType = body.shift === 'SHIFT_2' ? 'SHIFT_2' : 'SHIFT_1'
    const role: UserRole =
      body.role === 'ADMIN' ? 'ADMIN' : body.role === 'MODERATOR' ? 'MODERATOR' : 'STUDENT'
    const email = body.email?.trim() ? body.email.trim().toLowerCase() : null
    const fatherName = body.fatherName?.trim() || null
    const avatarUrl =
      body.avatarUrl?.trim() ||
      `/api/avatar?roll=${encodeURIComponent(rollNo)}&name=${encodeURIComponent(name)}&gender=${gender}&role=${role}`
    const passwordHash = await bcrypt.hash(getDefaultUserPassword(), 10)

    const created = await prisma.user.create({
      data: {
        rollNo,
        name,
        fatherName,
        phone,
        email,
        avatarUrl,
        gender,
        shift,
        role,
        passwordHash,
        isActive: true,
      },
      select: {
        id: true,
        rollNo: true,
        name: true,
        fatherName: true,
        phone: true,
        email: true,
        avatarUrl: true,
        gender: true,
        shift: true,
        role: true,
        isActive: true,
      },
    })

    return NextResponse.json({ user: created }, { status: 201 })
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'A user with this Roll No or Email already exists.' },
        { status: 409 }
      )
    }
    console.error('POST /api/students error:', err)
    return NextResponse.json({ error: 'Failed to create student.' }, { status: 500 })
  }
}
