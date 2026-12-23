import { PrismaClient, EntryStatus, CheckInMethod, QueueStatus, ShiftType } from '@prisma/client'
import crypto from 'node:crypto'

const prisma = new PrismaClient()

function formatDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } })
  if (!admin) {
    throw new Error('Admin user not found. Please run `npx prisma migrate deploy` first.')
  }

  const existingQueues = await prisma.queueSession.count()
  if (existingQueues > 0) {
    console.log('Queues already exist, skipping sample queue seed.')
    return
  }

  const students = await prisma.user.findMany({
    where: { role: 'STUDENT' },
    orderBy: { rollNo: 'asc' },
  })

  if (students.length < 7) {
    console.log('Not enough students seeded yet.')
    return
  }

  const now = new Date()
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const yesterdayStr = formatDate(yesterday)
  const todayStr = formatDate(now)

  // 1. Create a completed queue log from yesterday so Daily Logs has rich history immediately
  const yStart = new Date(yesterday)
  yStart.setHours(8, 30, 0, 0)
  const yEnd = new Date(yesterday)
  yEnd.setHours(11, 30, 0, 0)

  const yesterdayQueue = await prisma.queueSession.create({
    data: {
      date: yesterdayStr,
      title: 'BRTC-SICIP Morning Shift (Shift 1) Practice',
      shift: ShiftType.SHIFT_1,
      startTime: yStart,
      estimatedEndTime: yEnd,
      minutesPerTurn: 10,
      qrToken: crypto.randomBytes(8).toString('hex'),
      status: QueueStatus.COMPLETED,
      createdById: admin.id,
    },
  })

  const shift1Students = students.filter((s) => s.shift === ShiftType.SHIFT_1).slice(0, 6)
  for (let i = 0; i < shift1Students.length; i++) {
    const s = shift1Students[i]
    const tStart = new Date(yStart.getTime() + i * 11 * 60 * 1000)
    const duration = i === 2 ? 732 : i === 4 ? 545 : 610 + (i % 3) * 25
    const tEnd = new Date(tStart.getTime() + duration * 1000)
    const overtime = Math.max(0, duration - 600)
    await prisma.queueEntry.create({
      data: {
        queueId: yesterdayQueue.id,
        studentId: s.id,
        serialNo: i + 1,
        status: EntryStatus.COMPLETED,
        checkInMethod: i % 2 === 0 ? CheckInMethod.QR : CheckInMethod.MANUAL,
        checkedInAt: new Date(yStart.getTime() - (15 - i) * 60 * 1000),
        turnStartedAt: tStart,
        turnEndedAt: tEnd,
        allocatedSeconds: 600,
        durationSeconds: duration,
        overtimeSeconds: overtime,
        notes: overtime > 60 ? 'Extra parallel parking practice (+2m)' : 'Completed smoothly',
      },
    })
  }

  // 2. Create today's active queue with 2 completed, 1 active/driving, and 4 waiting students
  const tStart = new Date(now.getTime() - 30 * 60 * 1000)
  const tEnd = new Date(now.getTime() + 3 * 60 * 60 * 1000)

  const todayQueue = await prisma.queueSession.create({
    data: {
      date: todayStr,
      title: 'BRTC-SICIP 6th Round — Morning Shift (Shift 1)',
      shift: ShiftType.SHIFT_1,
      startTime: tStart,
      estimatedEndTime: tEnd,
      minutesPerTurn: 8,
      qrToken: 'DRIVE-TODAY-01',
      status: QueueStatus.ACTIVE,
      createdById: admin.id,
    },
  })

  const todayBatch = students.filter((s) => s.shift === ShiftType.SHIFT_1).slice(0, 7)
  // 2 completed
  for (let i = 0; i < 2; i++) {
    const start = new Date(now.getTime() - (24 - i * 10) * 60 * 1000)
    const dur = i === 0 ? 465 : 532
    const end = new Date(start.getTime() + dur * 1000)
    await prisma.queueEntry.create({
      data: {
        queueId: todayQueue.id,
        studentId: todayBatch[i].id,
        serialNo: i + 1,
        status: EntryStatus.COMPLETED,
        checkInMethod: CheckInMethod.QR,
        checkedInAt: new Date(tStart.getTime() + i * 60 * 1000),
        turnStartedAt: start,
        turnEndedAt: end,
        allocatedSeconds: 480,
        durationSeconds: dur,
        overtimeSeconds: Math.max(0, dur - 480),
      },
    })
  }

  // 1 currently driving (started 3 min ago out of 8 min)
  const activeEntry = await prisma.queueEntry.create({
    data: {
      queueId: todayQueue.id,
      studentId: todayBatch[2].id,
      serialNo: 3,
      status: EntryStatus.IN_PROGRESS,
      checkInMethod: CheckInMethod.QR,
      checkedInAt: new Date(tStart.getTime() + 3 * 60 * 1000),
      turnStartedAt: new Date(now.getTime() - 3 * 60 * 1000),
      allocatedSeconds: 480,
    },
  })

  // 4 waiting
  for (let i = 3; i < todayBatch.length; i++) {
    const entry = await prisma.queueEntry.create({
      data: {
        queueId: todayQueue.id,
        studentId: todayBatch[i].id,
        serialNo: i + 1,
        status: EntryStatus.WAITING,
        checkInMethod: i === 5 ? CheckInMethod.MANUAL : CheckInMethod.QR,
        checkedInAt: new Date(tStart.getTime() + i * 90 * 1000),
        allocatedSeconds: 480,
        notifiedAt: i <= 4 ? now : null,
        notifyMessage:
          i === 3
            ? 'You are UP NEXT! Please stand by near the training car.'
            : i === 4
            ? 'Your turn is 2nd in line. Get ready!'
            : null,
      },
    })

    if (i <= 4) {
      await prisma.turnAlert.create({
        data: {
          queueId: todayQueue.id,
          entryId: entry.id,
          studentId: todayBatch[i].id,
          positionAhead: i - 2,
          message:
            i === 3
              ? 'You are UP NEXT! Please get ready by the training car.'
              : 'Your turn is approaching (#2 in line). Please prepare.',
        },
      })
    }
  }

  console.log(`Seeded yesterday log (${yesterdayQueue.id}) and today active queue (${todayQueue.id}) with active entry ${activeEntry.id}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
