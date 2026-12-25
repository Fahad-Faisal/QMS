import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { LiveQueueBoard } from '@/components/LiveQueueBoard'
import type { QueueSessionDTO } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const user = await getCurrentUser()
  const isAdmin = user?.role === 'ADMIN'

  const queuesRaw = await prisma.queueSession.findMany({
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: 15,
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
        take: 15,
        include: {
          student: { select: { id: true, rollNo: true, name: true } },
        },
      },
    },
  })

  const queues: QueueSessionDTO[] = queuesRaw.map((q) => ({
    id: q.id,
    date: q.date,
    title: q.title,
    shift: q.shift,
    startTime: q.startTime.toISOString(),
    estimatedEndTime: q.estimatedEndTime.toISOString(),
    minutesPerTurn: q.minutesPerTurn,
    qrToken: isAdmin ? q.qrToken : '',
    status: q.status,
    createdAt: q.createdAt.toISOString(),
    entries: q.entries.map((e) => ({
      id: e.id,
      queueId: e.queueId,
      studentId: e.studentId,
      serialNo: e.serialNo,
      status: e.status,
      checkInMethod: e.checkInMethod,
      checkedInAt: e.checkedInAt.toISOString(),
      turnStartedAt: e.turnStartedAt ? e.turnStartedAt.toISOString() : null,
      turnEndedAt: e.turnEndedAt ? e.turnEndedAt.toISOString() : null,
      pausedAt: e.pausedAt ? e.pausedAt.toISOString() : null,
      pausedSeconds: e.pausedSeconds,
      allocatedSeconds: e.allocatedSeconds,
      durationSeconds: e.durationSeconds,
      overtimeSeconds: e.overtimeSeconds,
      notifiedAt: e.notifiedAt ? e.notifiedAt.toISOString() : null,
      notifyMessage: e.notifyMessage,
      notes: e.notes,
      student: {
        ...e.student,
        phone:
          isAdmin || user?.id === e.student.id
            ? e.student.phone
            : e.student.phone.replace(/(\+?\d{4})\d+(\d{3})/, '$1••••$2'),
      },
    })),
    alerts: q.alerts.map((a) => ({
      id: a.id,
      queueId: a.queueId,
      entryId: a.entryId,
      studentId: a.studentId,
      positionAhead: a.positionAhead,
      message: a.message,
      acknowledged: a.acknowledged,
      createdAt: a.createdAt.toISOString(),
      student: a.student,
    })),
  }))

  return (
    <LiveQueueBoard
      initialUser={user}
      initialQueues={queues}
      initialServerTime={new Date().toISOString()}
    />
  )
}
