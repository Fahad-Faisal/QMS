import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  try {
    const body = (await request.json()) as {
      currentPassword?: string
      newPassword?: string
    }

    const newPassword = (body.newPassword || '').trim()
    if (newPassword.length < 4) {
      return NextResponse.json(
        { error: 'New password must be at least 4 characters.' },
        { status: 400 }
      )
    }

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } })
    if (!dbUser) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 })
    }

    if (dbUser.passwordHash) {
      if (!body.currentPassword) {
        return NextResponse.json({ error: 'Current password is required.' }, { status: 400 })
      }
      const ok = await bcrypt.compare(body.currentPassword, dbUser.passwordHash)
      if (!ok) {
        return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 401 })
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, 10)
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('POST /api/auth/change-password error:', err)
    return NextResponse.json({ error: 'Failed to update password.' }, { status: 500 })
  }
}
