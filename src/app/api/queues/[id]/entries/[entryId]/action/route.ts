import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

type QueueAction =
  | 'START'
  | 'STOP_FINISH'
  | 'FINISH_AND_NEXT'
  | 'MOVE_TO_BOTTOM'
  | 'MARK_SKIPPED'
  | 'REMOVE'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; entryId: string }> }
) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id: queueId, entryId } = await context.params
    const body = (await request.json()) as {
      action: QueueAction
      notes?: string
      autoFinishCurrent?: boolean
    }

    const queue = await prisma.queueSession.findUnique({ where: { id: queueId } })
    if (!queue) {
      return NextResponse.json({ error: 'Queue session not found.' }, { status: 404 })
    }

    const entry = await prisma.queueEntry.findFirst({
      where: { id: entryId, queueId },
      include: { student: { select: { id: true, name: true, rollNo: true } } },
    })

    if (!entry) {
      return NextResponse.json({ error: 'Queue entry not found.' }, { status: 404 })
    }

    const now = new Date()

    if (body.action === 'START') {
      await prisma.$transaction(async (tx) => {
        const currentActive = await tx.queueEntry.findFirst({
          where: { queueId, status: 'IN_PROGRESS', id: { not: entryId } },
        })

        if (currentActive) {
          if (!body.autoFinishCurrent) {
            throw new Error('ANOTHER_ACTIVE')
          }
          const startAt = currentActive.turnStartedAt ?? now
          const dur = Math.max(1, Math.round((now.getTime() - startAt.getTime()) / 1000))
          const over = Math.max(0, dur - currentActive.allocatedSeconds)
          await tx.queueEntry.update({
            where: { id: currentActive.id },
            data: {
              status: 'COMPLETED',
              turnEndedAt: now,
              durationSeconds: dur,
              overtimeSeconds: over,
            },
          })
        }

        await tx.queueEntry.update({
          where: { id: entryId },
          data: {
            status: 'IN_PROGRESS',
            turnStartedAt: now,
            turnEndedAt: null,
            allocatedSeconds: queue.minutesPerTurn * 60,
          },
        })

        await tx.queueSession.update({
          where: { id: queueId },
          data: { status: 'ACTIVE' },
        })

        await tx.turnAlert.updateMany({
          where: { entryId },
          data: { acknowledged: true },
        })
      })

      return NextResponse.json({ ok: true, action: 'START', serverTime: now.toISOString() })
    }

    if (body.action === 'STOP_FINISH' || body.action === 'FINISH_AND_NEXT') {
      if (entry.status !== 'IN_PROGRESS') {
        return NextResponse.json(
          { error: 'Only an active (IN_PROGRESS) turn can be stopped and finished.' },
          { status: 400 }
        )
      }

      const startAt = entry.turnStartedAt ?? now
      const durationSeconds = Math.max(1, Math.round((now.getTime() - startAt.getTime()) / 1000))
      const overtimeSeconds = Math.max(0, durationSeconds - entry.allocatedSeconds)

      const nextStarted = await prisma.$transaction(async (tx) => {
        await tx.queueEntry.update({
          where: { id: entryId },
          data: {
            status: 'COMPLETED',
            turnEndedAt: now,
            durationSeconds,
            overtimeSeconds,
            notes: body.notes ?? entry.notes,
          },
        })

        if (body.action === 'FINISH_AND_NEXT') {
          const nextWaiting = await tx.queueEntry.findFirst({
            where: { queueId, status: 'WAITING' },
            orderBy: [{ serialNo: 'asc' }, { checkedInAt: 'asc' }],
          })

          if (nextWaiting) {
            await tx.queueEntry.update({
              where: { id: nextWaiting.id },
              data: {
                status: 'IN_PROGRESS',
                turnStartedAt: now,
                turnEndedAt: null,
                allocatedSeconds: queue.minutesPerTurn * 60,
              },
            })
            await tx.turnAlert.updateMany({
              where: { entryId: nextWaiting.id },
              data: { acknowledged: true },
            })
            return nextWaiting.id
          }
        }
        return null
      })

      return NextResponse.json({
        ok: true,
        action: body.action,
        durationSeconds,
        overtimeSeconds,
        nextStartedEntryId: nextStarted,
        serverTime: now.toISOString(),
      })
    }

    if (body.action === 'MOVE_TO_BOTTOM') {
      await prisma.$transaction(async (tx) => {
        const maxAgg = await tx.queueEntry.aggregate({
          where: { queueId },
          _max: { serialNo: true },
        })
        const nextSerial = (maxAgg._max.serialNo ?? 0) + 1

        await tx.queueEntry.update({
          where: { id: entryId },
          data: {
            status: 'WAITING',
            serialNo: nextSerial,
            turnStartedAt: null,
            turnEndedAt: null,
            notes: body.notes || 'Absent when called — moved to bottom of queue',
          },
        })
      })

      return NextResponse.json({ ok: true, action: 'MOVE_TO_BOTTOM' })
    }

    if (body.action === 'MARK_SKIPPED') {
      await prisma.queueEntry.update({
        where: { id: entryId },
        data: {
          status: 'SKIPPED',
          turnStartedAt: null,
          notes: body.notes || 'Marked absent / skipped (can still be started on arrival)',
        },
      })
      return NextResponse.json({ ok: true, action: 'MARK_SKIPPED' })
    }

    if (body.action === 'REMOVE') {
      await prisma.queueEntry.delete({ where: { id: entryId } })
      return NextResponse.json({ ok: true, action: 'REMOVE' })
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 })
  } catch (err) {
    if (err instanceof Error && err.message === 'ANOTHER_ACTIVE') {
      return NextResponse.json(
        { error: 'Another student is currently driving. Stop & finish their turn first.' },
        { status: 409 }
      )
    }
    console.error('POST /api/queues/[id]/entries/[entryId]/action error:', err)
    return NextResponse.json({ error: 'Failed to perform queue action.' }, { status: 500 })
  }
}
