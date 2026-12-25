import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'
import type { QueueStatus, ShiftType } from '@prisma/client'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    const queue = await prisma.queueSession.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, name: true, rollNo: true } },
        entries: {
          orderBy: [{ serialNo: 'asc' }, { checkedInAt: 'asc' }],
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
                role: true,
              },
            },
          },
        },
        alerts: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            student: { select: { id: true, rollNo: true, name: true } },
          },
        },
      },
    })

    if (!queue) {
      return NextResponse.json({ error: 'Queue session not found.' }, { status: 404 })
    }

    return NextResponse.json({ queue, serverTime: new Date().toISOString() })
  } catch (err) {
    console.error('GET /api/queues/[id] error:', err)
    return NextResponse.json({ error: 'Failed to load queue session.' }, { status: 500 })
  }
}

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
      title?: string
      date?: string
      shift?: ShiftType | 'ALL' | null
      startTime?: string
      estimatedEndTime?: string
      minutesPerTurn?: number
      status?: QueueStatus
      regenerateQr?: boolean
    }

    const existing = await prisma.queueSession.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Queue session not found.' }, { status: 404 })
    }

    const data: Record<string, unknown> = {}
    if (body.title !== undefined) data.title = body.title.trim()
    if (body.date !== undefined) data.date = body.date.trim()
    if (body.shift !== undefined) {
      data.shift = body.shift === 'SHIFT_1' || body.shift === 'SHIFT_2' ? body.shift : null
    }
    if (body.startTime !== undefined) data.startTime = new Date(body.startTime)
    if (body.estimatedEndTime !== undefined) data.estimatedEndTime = new Date(body.estimatedEndTime)
    if (body.status !== undefined) data.status = body.status
    if (body.regenerateQr) {
      data.qrToken = `DQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
    }

    let nextMinutes: number | undefined
    if (body.minutesPerTurn !== undefined) {
      nextMinutes = Math.min(60, Math.max(1, Number(body.minutesPerTurn) || 10))
      data.minutesPerTurn = nextMinutes
    }

    const wasNotActive = existing.status !== 'ACTIVE'
    const becomingActive = body.status === 'ACTIVE' && wasNotActive

    const updated = await prisma.$transaction(async (tx) => {
      const q = await tx.queueSession.update({
        where: { id },
        data,
      })

      if (nextMinutes !== undefined) {
        await tx.queueEntry.updateMany({
          where: { queueId: id, status: 'WAITING' },
          data: { allocatedSeconds: nextMinutes * 60 },
        })
      }

      if (becomingActive) {
        const now = new Date()
        const topWaiting = await tx.queueEntry.findMany({
          where: { queueId: id, status: 'WAITING' },
          orderBy: [{ serialNo: 'asc' }, { checkedInAt: 'asc' }],
          take: 3,
          include: {
            student: { select: { id: true, name: true, rollNo: true } },
          },
        })

        for (let i = 0; i < topWaiting.length; i++) {
          const item = topWaiting[i]
          const pos = i + 1
          const msg =
            pos === 1
              ? `Queue Started! UP NEXT (#1): ${item.student.name}, please proceed near the training car.`
              : `Queue Started! Turn Approaching (#${pos} in line): ${item.student.name}, get ready!`

          await tx.queueEntry.update({
            where: { id: item.id },
            data: { notifiedAt: now, notifyMessage: msg },
          })

          await tx.turnAlert.create({
            data: {
              queueId: id,
              entryId: item.id,
              studentId: item.studentId,
              positionAhead: pos,
              message: msg,
            },
          })
        }
      }

      return tx.queueSession.findUnique({
        where: { id: q.id },
        include: {
          entries: {
            orderBy: [{ serialNo: 'asc' }, { checkedInAt: 'asc' }],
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
                  role: true,
                },
              },
            },
          },
          alerts: {
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: {
              student: { select: { id: true, rollNo: true, name: true } },
            },
          },
        },
      })
    })

    return NextResponse.json({ queue: updated, serverTime: new Date().toISOString() })
  } catch (err) {
    console.error('PATCH /api/queues/[id] error:', err)
    return NextResponse.json({ error: 'Failed to update queue session.' }, { status: 500 })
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
    await prisma.queueSession.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('DELETE /api/queues/[id] error:', err)
    return NextResponse.json({ error: 'Failed to delete queue session.' }, { status: 500 })
  }
}
