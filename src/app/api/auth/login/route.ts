import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import {
  createSessionToken,
  getPhoneCandidates,
  SESSION_COOKIE_NAME,
} from '@/lib/auth'

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      identifier?: string
      phone?: string
      password?: string
      demoRollNo?: string
    }

    const demoEnabled = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN !== 'false'
    const isHttps =
      request.headers.get('x-forwarded-proto') === 'https' ||
      request.url.startsWith('https://')

    // Optional quick roll-number sign-in when demo login is enabled
    if (body.demoRollNo) {
      if (!demoEnabled) {
        return NextResponse.json(
          { error: 'Demo roll-number login is disabled. Please sign in with Phone & Password or Google.' },
          { status: 403 }
        )
      }

      const roll = body.demoRollNo.trim().toUpperCase()
      const student = await prisma.user.findUnique({
        where: { rollNo: roll },
      })

      if (!student || !student.isActive) {
        return NextResponse.json({ error: `No active user found for Roll No "${roll}".` }, { status: 404 })
      }

      if (student.role === 'ADMIN') {
        return NextResponse.json(
          { error: 'Admin login requires password or Google OAuth.' },
          { status: 403 }
        )
      }

      const token = await createSessionToken({
        id: student.id,
        role: student.role,
        rollNo: student.rollNo,
      })

      const response = NextResponse.json({
        user: {
          id: student.id,
          rollNo: student.rollNo,
          name: student.name,
          fatherName: student.fatherName,
          phone: student.phone,
          email: student.email,
          avatarUrl: student.avatarUrl,
          gender: student.gender,
          shift: student.shift,
          role: student.role,
        },
      })

      response.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      })

      return response
    }

    const identifier = (body.phone || body.identifier || '').trim()
    const password = body.password || ''

    if (!identifier || !password) {
      return NextResponse.json(
        { error: 'Phone number (or Roll No) and password are required.' },
        { status: 400 }
      )
    }

    const phoneCandidates = getPhoneCandidates(identifier)

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: { in: phoneCandidates } },
          { rollNo: { equals: identifier, mode: 'insensitive' } },
          { email: { equals: identifier, mode: 'insensitive' } },
        ],
      },
    })

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Invalid phone number or password.' }, { status: 401 })
    }

    if (!user.passwordHash) {
      return NextResponse.json(
        { error: 'No password is set on this account. Use Google OAuth or contact Admin.' },
        { status: 401 }
      )
    }

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Invalid phone number or password.' }, { status: 401 })
    }

    const token = await createSessionToken({
      id: user.id,
      role: user.role,
      rollNo: user.rollNo,
    })

    const response = NextResponse.json({
      user: {
        id: user.id,
        rollNo: user.rollNo,
        name: user.name,
        fatherName: user.fatherName,
        phone: user.phone,
        email: user.email,
        avatarUrl: user.avatarUrl,
        gender: user.gender,
        shift: user.shift,
        role: user.role,
      },
    })

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })

    return response
  } catch (err) {
    console.error('Login error:', err)
    return NextResponse.json({ error: 'Unable to sign in.' }, { status: 500 })
  }
}
