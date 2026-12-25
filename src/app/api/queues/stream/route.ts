import { NextRequest } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { fetchQueuesList, getQueueFingerprint } from '@/lib/queue-queries'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  const isAdmin = user?.role === 'ADMIN'
  const encoder = new TextEncoder()
  let closed = false

  request.signal.addEventListener('abort', () => {
    closed = true
  })

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (eventName: string, data: unknown) => {
        if (closed) return
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          )
        } catch {
          closed = true
        }
      }

      const sendComment = (comment: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`: ${comment}\n\n`))
        } catch {
          closed = true
        }
      }

      try {
        let lastFingerprint = await getQueueFingerprint()
        const initialRaw = await fetchQueuesList()
        sendEvent('queue', {
          queues: initialRaw.map((q) => ({ ...q, qrToken: isAdmin ? q.qrToken : '' })),
          serverTime: new Date().toISOString(),
        })

        const startedAt = Date.now()
        let ticks = 0

        // Stream changes every ~1s for up to 24s so Vercel serverless never times out,
        // while EventSource seamlessly reconnects.
        while (!closed && Date.now() - startedAt < 24_000) {
          await new Promise((r) => setTimeout(r, 1000))
          if (closed) break
          ticks++

          const currentFingerprint = await getQueueFingerprint()
          if (currentFingerprint !== lastFingerprint) {
            lastFingerprint = currentFingerprint
            const queuesRaw = await fetchQueuesList()
            sendEvent('queue', {
              queues: queuesRaw.map((q) => ({ ...q, qrToken: isAdmin ? q.qrToken : '' })),
              serverTime: new Date().toISOString(),
            })
          } else if (ticks % 8 === 0) {
            sendComment('keepalive')
          }
        }
      } catch (err) {
        console.error('SSE /api/queues/stream error:', err)
      } finally {
        if (!closed) {
          try {
            controller.close()
          } catch {
            // Ignore double close
          }
        }
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
