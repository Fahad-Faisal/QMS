import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { alertId?: string }
    if (!body.alertId) {
      return NextResponse.json({ error: 'alertId is required.' }, { status: 400 })
    }
    await prisma.turnAlert.update({
      where: { id: body.alertId },
      data: { acknowledged: true },
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('POST /api/alerts/ack error:', err)
    return NextResponse.json({ error: 'Failed to acknowledge alert.' }, { status: 500 })
  }
}
