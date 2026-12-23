import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import type { CheckInMethod } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const token = searchParams.get('token')?.trim()
    const queueId = searchParams.get('queueId')?.trim()
    const rollNo = searchParams.get('rollNo')?.trim().toUpperCase()

    const currentUser = await getCurrentUser()

    let queue = null
    if (token) {
      queue = await prisma.queueSession.findUnique({
        where: { qrToken: token },
        include: {
          _count: {
            select: { entries: true },
          },
        },
      })
    } else if (queueId) {
      queue = await prisma.queueSession.findUnique({
        where: { id: queueId },
        include: {
          _count: {
            select: { entries: true },
          },
        },
      })
    } else {
      queue = await prisma.queueSession.findFirst({
        where: { status: { in: ['ACTIVE', 'OPEN'] } },
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { entries: true },
          },
        },
      })
    }

    let studentPreview = null
    const lookupRoll = rollNo || (currentUser?.role === 'STUDENT' ? currentUser.rollNo : undefined)

    if (lookupRoll) {
      const student = await prisma.user.findUnique({
        where: { rollNo: lookupRoll },
        select: {
          id: true,
          rollNo: true,
          name: true,
          phone: true,
          avatarUrl: true,
          gender: true,
          shift: true,
          role: true,
          isActive: true,
        },
      })

      if (student && student.isActive && student.role === 'STUDENT') {
        let existingEntry = null
        if (queue) {
          existingEntry = await prisma.queueEntry.findUnique({
            where: {
              queueId_studentId: {
                queueId: queue.id,
                studentId: student.id,
              },
            },
            select: { id: true, serialNo: true, status: true, checkedInAt: true },
          })
        }

        // Mask phone slightly if visitor is unauthenticated and not checking their own logged-in profile
        const showFullPhone = Boolean(currentUser && (currentUser.role === 'ADMIN' || currentUser.id === student.id))
        const maskedPhone = showFullPhone
          ? student.phone
          : student.phone.replace(/(\+?\d{4})\d+(\d{3})/, '$1••••$2')

        studentPreview = {
          id: student.id,
          rollNo: student.rollNo,
          name: student.name,
          phone: maskedPhone,
          avatarUrl: student.avatarUrl,
          gender: student.gender,
          shift: student.shift,
          alreadyInQueue: Boolean(existingEntry),
          existingEntry,
        }
      }
    }

    return NextResponse.json({
      queue: queue
        ? {
            id: queue.id,
            title: queue.title,
            date: queue.date,
            shift: queue.shift,
            status: queue.status,
            minutesPerTurn: queue.minutesPerTurn,
            startTime: queue.startTime,
            estimatedEndTime: queue.estimatedEndTime,
            qrToken: queue.qrToken,
            totalEntries: queue._count.entries,
          }
        : null,
      tokenValid: Boolean(token && queue && (queue.status === 'OPEN' || queue.status === 'ACTIVE')),
      studentPreview,
    })
  } catch (err) {
    console.error('GET /api/checkin error:', err)
    return NextResponse.json({ error: 'Failed to inspect check-in details.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      token?: string
      queueId?: string
      rollNo?: string
      deviceToken?: string
      method?: CheckInMethod
    }

    const currentUser = await getCurrentUser()
    const isAdmin = currentUser?.role === 'ADMIN'

    const rollNo = (body.rollNo || '').trim().toUpperCase()
    if (!rollNo) {
      return NextResponse.json({ error: 'Roll number is required.' }, { status: 400 })
    }

    // Locate queue session
    const queue = body.token
      ? await prisma.queueSession.findUnique({ where: { qrToken: body.token.trim() } })
      : body.queueId
      ? await prisma.queueSession.findUnique({ where: { id: body.queueId } })
      : null

    if (!queue) {
      return NextResponse.json({ error: 'Queue session not found or invalid QR code.' }, { status: 404 })
    }

    if (queue.status === 'COMPLETED') {
      return NextResponse.json({ error: 'This queue session has already ended.' }, { status: 400 })
    }

    // Non-admins MUST present the live session QR token
    if (!isAdmin) {
      if (!body.token || body.token.trim() !== queue.qrToken) {
        return NextResponse.json(
          { error: 'Valid QR session token is required to join the queue. Please scan the ground QR code.' },
          { status: 403 }
        )
      }
      if (queue.status === 'PAUSED') {
        return NextResponse.json(
          { error: 'Check-in is temporarily paused by the instructor.' },
          { status: 400 }
        )
      }
    }

    const student = await prisma.user.findUnique({
      where: { rollNo },
    })

    if (!student || !student.isActive) {
      return NextResponse.json(
        { error: `Student with Roll No "${rollNo}" was not found.` },
        { status: 404 }
      )
    }

    if (student.role === 'ADMIN') {
      return NextResponse.json(
        { error: 'Admin profile cannot be added as a student driver.' },
        { status: 400 }
      )
    }

    // If signed in as a student, enforce checking in as yourself
    if (currentUser && currentUser.role === 'STUDENT' && currentUser.id !== student.id) {
      return NextResponse.json(
        {
          error: `You are signed in as ${currentUser.name} (${currentUser.rollNo}). You can only check in for yourself.`,
        },
        { status: 403 }
      )
    }

    const deviceToken = body.deviceToken?.trim() || null

    const result = await prisma.$transaction(async (tx) => {
      // Check duplicate check-in
      const existing = await tx.queueEntry.findUnique({
        where: {
          queueId_studentId: {
            queueId: queue.id,
            studentId: student.id,
          },
        },
        include: {
          student: {
            select: { id: true, rollNo: true, name: true, avatarUrl: true, shift: true },
          },
        },
      })

      if (existing) {
        return { kind: 'duplicate' as const, entry: existing }
      }

      // Single-device anti-cheating lock for non-admin check-ins
      if (!isAdmin && deviceToken) {
        const deviceConflict = await tx.queueEntry.findFirst({
          where: {
            queueId: queue.id,
            deviceToken,
            studentId: { not: student.id },
          },
          include: {
            student: { select: { rollNo: true, name: true } },
          },
        })

        if (deviceConflict) {
          return {
            kind: 'deviceConflict' as const,
            otherStudent: deviceConflict.student,
          }
        }
      }

      const maxAgg = await tx.queueEntry.aggregate({
        where: { queueId: queue.id },
        _max: { serialNo: true },
      })

      const nextSerial = (maxAgg._max.serialNo ?? 0) + 1
      const method: CheckInMethod = isAdmin
        ? body.method || 'ADMIN'
        : body.method === 'MANUAL'
        ? 'MANUAL'
        : 'QR'

      const created = await tx.queueEntry.create({
        data: {
          queueId: queue.id,
          studentId: student.id,
          serialNo: nextSerial,
          status: 'WAITING',
          checkInMethod: method,
          deviceToken: isAdmin ? null : deviceToken,
          allocatedSeconds: queue.minutesPerTurn * 60,
        },
        include: {
          student: {
            select: {
              id: true,
              rollNo: true,
              name: true,
              phone: true,
              avatarUrl: true,
              gender: true,
              shift: true,
            },
          },
        },
      })

      return { kind: 'created' as const, entry: created }
    })

    if (result.kind === 'duplicate') {
      return NextResponse.json(
        {
          error: `${result.entry.student.name} (${result.entry.student.rollNo}) is already checked in at Serial #${result.entry.serialNo} (${result.entry.status}).`,
          entry: result.entry,
        },
        { status: 409 }
      )
    }

    if (result.kind === 'deviceConflict') {
      return NextResponse.json(
        {
          error: `Anti-cheat lock: This device already checked in ${result.otherStudent.name} (${result.otherStudent.rollNo}) for this session. Please ask the Admin for manual check-in.`,
        },
        { status: 409 }
      )
    }

    return NextResponse.json({ entry: result.entry, queueId: queue.id }, { status: 201 })
  } catch (err) {
    console.error('POST /api/checkin error:', err)
    return NextResponse.json({ error: 'Failed to check into queue.' }, { status: 500 })
  }
}
