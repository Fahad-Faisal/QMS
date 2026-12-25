import { prisma } from './prisma'
import type { QueueStatus, ShiftType } from '@prisma/client'

export async function fetchQueuesList(filters?: {
  date?: string | null
  status?: QueueStatus | null
  shift?: ShiftType | null
}) {
  const where: Record<string, unknown> = {}
  if (filters?.date) where.date = filters.date
  if (filters?.status) where.status = filters.status
  if (filters?.shift) where.shift = filters.shift

  return prisma.queueSession.findMany({
    where,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: 25,
    include: {
      createdBy: {
        select: { id: true, name: true, rollNo: true },
      },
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
          student: {
            select: { id: true, rollNo: true, name: true },
          },
        },
      },
    },
  })
}

export async function getQueueFingerprint(): Promise<string> {
  const [qAgg, eAgg, aAgg, eCount] = await Promise.all([
    prisma.queueSession.aggregate({
      _max: { updatedAt: true },
      _count: { id: true },
    }),
    prisma.queueEntry.aggregate({
      _max: {
        checkedInAt: true,
        turnStartedAt: true,
        turnEndedAt: true,
        pausedAt: true,
        notifiedAt: true,
        serialNo: true,
      },
      _sum: { serialNo: true, pausedSeconds: true },
      _count: { id: true },
    }),
    prisma.turnAlert.aggregate({
      _max: { createdAt: true },
      _count: { id: true },
    }),
    prisma.queueEntry.groupBy({
      by: ['status'],
      _count: { id: true },
    }),
  ])

  const statusSig = eCount
    .map((g) => `${g.status}:${g._count.id}`)
    .sort()
    .join(',')

  return [
    qAgg._count.id,
    qAgg._max.updatedAt?.getTime() ?? 0,
    eAgg._count.id,
    eAgg._sum.serialNo ?? 0,
    eAgg._sum.pausedSeconds ?? 0,
    eAgg._max.checkedInAt?.getTime() ?? 0,
    eAgg._max.turnStartedAt?.getTime() ?? 0,
    eAgg._max.turnEndedAt?.getTime() ?? 0,
    eAgg._max.pausedAt?.getTime() ?? 0,
    eAgg._max.notifiedAt?.getTime() ?? 0,
    aAgg._count.id,
    aAgg._max.createdAt?.getTime() ?? 0,
    statusSig,
  ].join('|')
}
