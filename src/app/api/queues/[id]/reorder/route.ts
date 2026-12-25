import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id: queueId } = await context.params
    const body = (await request.json()) as {
      orderedEntryIds?: string[]
      sortBy?: 'FCFS' | 'ROLL'
    }

    const queue = await prisma.queueSession.findUnique({ where: { id: queueId } })
    if (!queue) {
      return NextResponse.json({ error: 'Queue session not found.' }, { status: 404 })
    }

    const entries = await prisma.queueEntry.findMany({
      where: { queueId },
      orderBy: [{ serialNo: 'asc' }, { checkedInAt: 'asc' }],
      include: {
        student: { select: { rollNo: true } },
      },
    })

    const fixedEntries = entries.filter((e) => e.status === 'COMPLETED' || e.status === 'IN_PROGRESS')
    const waitingEntries = entries.filter((e) => e.status === 'WAITING')
    const skippedEntries = entries.filter((e) => e.status === 'SKIPPED')

    const maxFixedSerial = fixedEntries.reduce((max, e) => Math.max(max, e.serialNo), 0)

    const reorderedWaiting = [...waitingEntries]
    if (body.sortBy === 'FCFS') {
      reorderedWaiting.sort(
        (a, b) => new Date(a.checkedInAt).getTime() - new Date(b.checkedInAt).getTime()
      )
    } else if (body.sortBy === 'ROLL') {
      reorderedWaiting.sort((a, b) =>
        a.student.rollNo.localeCompare(b.student.rollNo, undefined, { numeric: true })
      )
    } else if (Array.isArray(body.orderedEntryIds) && body.orderedEntryIds.length > 0) {
      const rank = new Map<string, number>()
      body.orderedEntryIds.forEach((id, idx) => rank.set(id, idx))
      reorderedWaiting.sort((a, b) => {
        const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER
        const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER
        if (ra !== rb) return ra - rb
        return a.serialNo - b.serialNo
      })
    }

    await prisma.$transaction(async (tx) => {
      let nextSerial = maxFixedSerial + 1
      for (const w of reorderedWaiting) {
        await tx.queueEntry.update({
          where: { id: w.id },
          data: { serialNo: nextSerial++ },
        })
      }
      for (const s of skippedEntries) {
        await tx.queueEntry.update({
          where: { id: s.id },
          data: { serialNo: nextSerial++ },
        })
      }
      await tx.queueSession.update({
        where: { id: queueId },
        data: { updatedAt: new Date() },
      })
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('POST /api/queues/[id]/reorder error:', err)
    return NextResponse.json({ error: 'Failed to reorder queue list.' }, { status: 500 })
  }
}
