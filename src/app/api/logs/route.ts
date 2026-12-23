import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import type { EntryStatus, ShiftType } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')?.trim()
    const shift = searchParams.get('shift') as ShiftType | 'ALL' | null
    const status = searchParams.get('status') as EntryStatus | 'ALL' | null
    const q = searchParams.get('q')?.trim()

    const queueWhere: Record<string, unknown> = {}
    if (date) queueWhere.date = date

    const entryWhere: Record<string, unknown> = {}
    if (Object.keys(queueWhere).length > 0) {
      entryWhere.queue = queueWhere
    }
    if (status && status !== 'ALL') {
      entryWhere.status = status
    }

    const studentFilter: Record<string, unknown> = {}
    if (shift === 'SHIFT_1' || shift === 'SHIFT_2') {
      studentFilter.shift = shift
    }
    if (q) {
      studentFilter.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { rollNo: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
      ]
    }
    if (Object.keys(studentFilter).length > 0) {
      entryWhere.student = studentFilter
    }

    const entries = await prisma.queueEntry.findMany({
      where: entryWhere,
      orderBy: [{ queue: { date: 'desc' } }, { serialNo: 'asc' }],
      take: 300,
      include: {
        queue: {
          select: {
            id: true,
            date: true,
            title: true,
            shift: true,
            startTime: true,
            estimatedEndTime: true,
            minutesPerTurn: true,
            status: true,
          },
        },
        student: {
          select: {
            id: true,
            rollNo: true,
            name: true,
            avatarUrl: true,
            shift: true,
            gender: true,
          },
        },
      },
    })

    const completed = entries.filter((e) => e.status === 'COMPLETED' && e.durationSeconds !== null)
    const avgDurationSeconds =
      completed.length > 0
        ? Math.round(completed.reduce((acc, e) => acc + (e.durationSeconds ?? 0), 0) / completed.length)
        : 0
    const overtimeCount = completed.filter((e) => (e.overtimeSeconds ?? 0) > 0).length

    const availableDatesRaw = await prisma.queueSession.findMany({
      select: { date: true },
      distinct: ['date'],
      orderBy: { date: 'desc' },
      take: 30,
    })

    return NextResponse.json({
      entries,
      availableDates: availableDatesRaw.map((d) => d.date),
      summary: {
        totalLogs: entries.length,
        completedCount: completed.length,
        avgDurationSeconds,
        overtimeCount,
      },
    })
  } catch (err) {
    console.error('GET /api/logs error:', err)
    return NextResponse.json({ error: 'Failed to load daily logs.' }, { status: 500 })
  }
}
