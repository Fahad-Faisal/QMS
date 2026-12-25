import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireQueueManager } from '@/lib/auth'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireQueueManager()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id: queueId } = await context.params
    const queue = await prisma.queueSession.findUnique({ where: { id: queueId } })
    if (!queue) {
      return NextResponse.json({ error: 'Queue session not found.' }, { status: 404 })
    }
    if (queue.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: 'Queue has not started yet. Admin must press "Start Queue" first.' },
        { status: 400 }
      )
    }

    const body = (await request.json()) as {
      count?: number
      entryId?: string
      customMessage?: string
    }

    const now = new Date()

    if (body.entryId) {
      const entry = await prisma.queueEntry.findFirst({
        where: { id: body.entryId, queueId },
        include: { student: { select: { id: true, name: true, rollNo: true } } },
      })
      if (!entry) {
        return NextResponse.json({ error: 'Entry not found.' }, { status: 404 })
      }

      const message =
        body.customMessage?.trim() ||
        `Heads up ${entry.student.name} (${entry.student.rollNo}): please prepare for your driving turn!`

      await prisma.$transaction([
        prisma.queueEntry.update({
          where: { id: entry.id },
          data: { notifiedAt: now, notifyMessage: message },
        }),
        prisma.turnAlert.create({
          data: {
            queueId,
            entryId: entry.id,
            studentId: entry.studentId,
            positionAhead: 1,
            message,
          },
        }),
      ])

      return NextResponse.json({ notifiedCount: 1, students: [entry.student] })
    }

    const count = Math.min(3, Math.max(1, Number(body.count) || 1))
    const waitingEntries = await prisma.queueEntry.findMany({
      where: { queueId, status: 'WAITING' },
      orderBy: [{ serialNo: 'asc' }, { checkedInAt: 'asc' }],
      take: count,
      include: {
        student: { select: { id: true, name: true, rollNo: true, phone: true } },
      },
    })

    if (waitingEntries.length === 0) {
      return NextResponse.json({ error: 'No waiting students in the queue to notify.' }, { status: 400 })
    }

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < waitingEntries.length; i++) {
        const item = waitingEntries[i]
        const pos = i + 1
        const defaultMsg =
          pos === 1
            ? `UP NEXT (#1): ${item.student.name}, please stand by near the training car now!`
            : `TURN APPROACHING (#${pos} in line): ${item.student.name}, your driving turn will come very soon. Get ready!`
        const msg = body.customMessage?.trim() || defaultMsg

        await tx.queueEntry.update({
          where: { id: item.id },
          data: { notifiedAt: now, notifyMessage: msg },
        })

        await tx.turnAlert.create({
          data: {
            queueId,
            entryId: item.id,
            studentId: item.studentId,
            positionAhead: pos,
            message: msg,
          },
        })
      }
    })

    return NextResponse.json({
      notifiedCount: waitingEntries.length,
      students: waitingEntries.map((e) => e.student),
    })
  } catch (err) {
    console.error('POST /api/queues/[id]/notify error:', err)
    return NextResponse.json({ error: 'Failed to send approaching-turn notifications.' }, { status: 500 })
  }
}
