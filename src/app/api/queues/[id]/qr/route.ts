import { NextRequest, NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { prisma } from '@/lib/prisma'
import { getAppBaseUrl, requireAdmin } from '@/lib/auth'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await context.params
    const queue = await prisma.queueSession.findUnique({
      where: { id },
      select: { id: true, title: true, date: true, qrToken: true, status: true },
    })

    if (!queue) {
      return NextResponse.json({ error: 'Queue not found.' }, { status: 404 })
    }

    const baseUrl = getAppBaseUrl(request.url)
    const checkInUrl = `${baseUrl}/checkin?token=${encodeURIComponent(queue.qrToken)}`

    const dataUrl = await QRCode.toDataURL(checkInUrl, {
      width: 380,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })

    return NextResponse.json({
      queueId: queue.id,
      qrToken: queue.qrToken,
      checkInUrl,
      dataUrl,
    })
  } catch (err) {
    console.error('GET /api/queues/[id]/qr error:', err)
    return NextResponse.json({ error: 'Failed to generate QR code.' }, { status: 500 })
  }
}
