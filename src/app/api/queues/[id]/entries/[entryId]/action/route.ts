import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireQueueManager } from '@/lib/auth'

type QueueAction =
  | 'START'
  | 'PAUSE_TIMER'
  | 'RESUME_TIMER'
  | 'STOP_FINISH'
  | 'FINISH_AND_NEXT'
  | 'MOVE_TO_BOTTOM'
  | 'MARK_SKIPPED'
  | 'REMOVE'

function computeElapsedSeconds(
  startAt: Date,
  pausedAt: Date | null,
  pausedSeconds: number,
  now: Date
): number {
  const extraPause = pausedAt
    ? Math.max(0, Math.round((now.getTime() - pausedAt.getTime()) / 1000))
    : 0
  return Math.max(1, Math.round((now.getTime() - startAt.getTime()) / 1000) - (pausedSeconds + extraPause))
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; entryId: string }> }
) {
  const auth = await requireQueueManager()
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

    if (body.action === 'REMOVE' && auth.user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Only Admin can remove entries from the queue.' },
        { status: 403 }
      )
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
      if (queue.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: 'Queue has not started yet. Admin must press "Start Queue" first.' },
          { status: 400 }
        )
      }

      await prisma.$transaction(async (tx) => {
        const currentActive = await tx.queueEntry.findFirst({
          where: { queueId, status: 'IN_PROGRESS', id: { not: entryId } },
        })

        if (currentActive) {
          if (!body.autoFinishCurrent) {
            throw new Error('ANOTHER_ACTIVE')
          }
          const startAt = currentActive.turnStartedAt ?? now
          const dur = computeElapsedSeconds(
            startAt,
            currentActive.pausedAt,
            currentActive.pausedSeconds,
            now
          )
          const over = Math.max(0, dur - currentActive.allocatedSeconds)
          await tx.queueEntry.update({
            where: { id: currentActive.id },
            data: {
              status: 'COMPLETED',
              turnEndedAt: now,
              pausedAt: null,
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
            pausedAt: null,
            pausedSeconds: 0,
            allocatedSeconds: queue.minutesPerTurn * 60,
          },
        })

        await tx.turnAlert.updateMany({
          where: { entryId },
          data: { acknowledged: true },
        })
      })

      return NextResponse.json({ ok: true, action: 'START', serverTime: now.toISOString() })
    }

    if (body.action === 'PAUSE_TIMER') {
      if (entry.status !== 'IN_PROGRESS') {
        return NextResponse.json({ error: 'Only a running turn can be paused.' }, { status: 400 })
      }
      if (entry.pausedAt) {
        return NextResponse.json({ error: 'Timer is already paused.' }, { status: 400 })
      }

      await prisma.queueEntry.update({
        where: { id: entryId },
        data: { pausedAt: now },
      })

      return NextResponse.json({ ok: true, action: 'PAUSE_TIMER', serverTime: now.toISOString() })
    }

    if (body.action === 'RESUME_TIMER') {
      if (entry.status !== 'IN_PROGRESS') {
        return NextResponse.json({ error: 'Only an active turn can be resumed.' }, { status: 400 })
      }
      if (!entry.pausedAt) {
        return NextResponse.json({ error: 'Timer is not paused.' }, { status: 400 })
      }

      const pauseGap = Math.max(0, Math.round((now.getTime() - entry.pausedAt.getTime()) / 1000))
      await prisma.queueEntry.update({
        where: { id: entryId },
        data: {
          pausedAt: null,
          pausedSeconds: entry.pausedSeconds + pauseGap,
        },
      })

      return NextResponse.json({ ok: true, action: 'RESUME_TIMER', serverTime: now.toISOString() })
    }

    if (body.action === 'STOP_FINISH' || body.action === 'FINISH_AND_NEXT') {
      if (entry.status !== 'IN_PROGRESS') {
        return NextResponse.json(
          { error: 'Only an active (IN_PROGRESS) turn can be stopped and finished.' },
          { status: 400 }
        )
      }

      if (body.action === 'FINISH_AND_NEXT' && queue.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: 'Queue is not active. Resume or start the queue first.' },
          { status: 400 }
        )
      }

      const startAt = entry.turnStartedAt ?? now
      const durationSeconds = computeElapsedSeconds(
        startAt,
        entry.pausedAt,
        entry.pausedSeconds,
        now
      )
      const overtimeSeconds = Math.max(0, durationSeconds - entry.allocatedSeconds)

      const nextStarted = await prisma.$transaction(async (tx) => {
        await tx.queueEntry.update({
          where: { id: entryId },
          data: {
            status: 'COMPLETED',
            turnEndedAt: now,
            pausedAt: null,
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
                pausedAt: null,
                pausedSeconds: 0,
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
            pausedAt: null,
            pausedSeconds: 0,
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
          pausedAt: null,
          pausedSeconds: 0,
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
