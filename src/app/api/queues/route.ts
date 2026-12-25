import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getCurrentUser, requireAdmin } from '@/lib/auth'
import { fetchQueuesList } from '@/lib/queue-queries'
import type { QueueStatus, ShiftType } from '@prisma/client'

function generateQrToken() {
  return `DQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    const isAdmin = user?.role === 'ADMIN'
    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')
    const statusParam = searchParams.get('status') as QueueStatus | null
    const shiftParam = searchParams.get('shift') as ShiftType | null

    const queuesRaw = await fetchQueuesList({
      date,
      status: statusParam,
      shift: shiftParam,
    })

    const queues = queuesRaw.map((q) => ({
      ...q,
      qrToken: isAdmin ? q.qrToken : '',
    }))

    return NextResponse.json({
      queues,
      serverTime: new Date().toISOString(),
    })
  } catch (err) {
    console.error('GET /api/queues error:', err)
    return NextResponse.json({ error: 'Failed to load queues.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as {
      date?: string
      title?: string
      shift?: ShiftType | 'ALL' | null
      startTime?: string
      estimatedEndTime?: string
      minutesPerTurn?: number
      status?: QueueStatus
    }

    const date = (body.date || new Date().toISOString().slice(0, 10)).trim()
    const shiftValue: ShiftType | null =
      body.shift === 'SHIFT_1' || body.shift === 'SHIFT_2' ? body.shift : null

    const startTime = body.startTime ? new Date(body.startTime) : new Date()
    const estimatedEndTime = body.estimatedEndTime
      ? new Date(body.estimatedEndTime)
      : new Date(startTime.getTime() + 3 * 60 * 60 * 1000)

    const minutesPerTurn = Math.min(60, Math.max(1, Number(body.minutesPerTurn) || 10))
    const shiftLabel =
      shiftValue === 'SHIFT_1' ? 'Shift 1 (Morning)' : shiftValue === 'SHIFT_2' ? 'Shift 2 (Afternoon)' : 'Combined Shifts'
    const title = (body.title || `Driving Practice — ${shiftLabel}`).trim()

    const queue = await prisma.queueSession.create({
      data: {
        date,
        title,
        shift: shiftValue,
        startTime,
        estimatedEndTime,
        minutesPerTurn,
        qrToken: generateQrToken(),
        status: body.status || 'OPEN',
        createdById: auth.user.id,
      },
      include: {
        entries: true,
        alerts: true,
      },
    })

    return NextResponse.json({ queue, serverTime: new Date().toISOString() }, { status: 201 })
  } catch (err) {
    console.error('POST /api/queues error:', err)
    return NextResponse.json({ error: 'Failed to create queue session.' }, { status: 500 })
  }
}
