import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getDefaultUserPassword, requireAdmin } from '@/lib/auth'
import type { Gender, ShiftType, UserRole } from '@prisma/client'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await context.params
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
      isActive?: boolean
      resetPassword?: boolean
    }

    const data: Record<string, unknown> = {}
    if (body.rollNo !== undefined) data.rollNo = body.rollNo.trim().toUpperCase()
    if (body.name !== undefined) data.name = body.name.trim()
    if (body.fatherName !== undefined) data.fatherName = body.fatherName?.trim() || null
    if (body.phone !== undefined) data.phone = body.phone.trim()
    if (body.email !== undefined) {
      data.email = body.email && body.email.trim() ? body.email.trim().toLowerCase() : null
    }
    if (body.avatarUrl !== undefined) data.avatarUrl = body.avatarUrl?.trim() || null
    if (body.gender !== undefined) data.gender = body.gender
    if (body.shift !== undefined) data.shift = body.shift
    if (body.role !== undefined) data.role = body.role
    if (body.isActive !== undefined) data.isActive = body.isActive
    if (body.resetPassword) {
      data.passwordHash = await bcrypt.hash(getDefaultUserPassword(), 10)
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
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

    return NextResponse.json({ user: updated })
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'Roll No or Email conflicts with an existing user.' },
        { status: 409 }
      )
    }
    console.error('PATCH /api/students/[id] error:', err)
    return NextResponse.json({ error: 'Failed to update student.' }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await context.params
    if (id === auth.user.id) {
      return NextResponse.json({ error: 'Cannot delete the currently signed-in Admin.' }, { status: 400 })
    }
    await prisma.user.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('DELETE /api/students/[id] error:', err)
    return NextResponse.json({ error: 'Failed to delete student.' }, { status: 500 })
  }
}
