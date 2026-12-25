'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { BellRing, CarFront, Clock, X } from 'lucide-react'
import type { QueueSessionDTO, UserSummary } from '@/lib/types'
import { playChime, triggerBrowserNotification } from '@/lib/alerts'

interface SiteWideTurnMonitorProps {
  user: UserSummary | null
}

interface ToastAlert {
  id: string
  title: string
  message: string
  urgent: boolean
}

export function SiteWideTurnMonitor({ user }: SiteWideTurnMonitorProps) {
  const [queues, setQueues] = useState<QueueSessionDTO[]>([])
  const [clockOffsetMs, setClockOffsetMs] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [toastAlert, setToastAlert] = useState<ToastAlert | null>(null)
  const lastNotifiedSigRef = useRef<string>('')

  useEffect(() => {
    let es: EventSource | null = null
    let closed = false

    const handlePayload = (payload: { queues: QueueSessionDTO[]; serverTime: string }) => {
      setQueues(payload.queues)
      setClockOffsetMs(new Date(payload.serverTime).getTime() - Date.now())
      window.dispatchEvent(new CustomEvent('drivequeue:sse-update', { detail: payload }))
    }

    const connectSse = () => {
      if (closed) return
      es = new EventSource('/api/queues/stream')
      es.addEventListener('queue', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent).data) as {
            queues: QueueSessionDTO[]
            serverTime: string
          }
          handlePayload(data)
        } catch {
          // Ignore malformed SSE chunks
        }
      })
      es.onerror = () => {
        es?.close()
        if (!closed) {
          window.setTimeout(connectSse, 2000)
        }
      }
    }

    connectSse()

    const handleManualTrigger = async () => {
      try {
        const res = await fetch('/api/queues', { cache: 'no-store' })
        if (!res.ok) return
        const data = (await res.json()) as {
          queues: QueueSessionDTO[]
          serverTime: string
        }
        handlePayload(data)
      } catch {
        // Ignore network errors
      }
    }

    window.addEventListener('drivequeue:force-sync', handleManualTrigger)
    const tickId = window.setInterval(() => setNowMs(Date.now()), 5000)

    return () => {
      closed = true
      es?.close()
      window.removeEventListener('drivequeue:force-sync', handleManualTrigger)
      window.clearInterval(tickId)
    }
  }, [])

  const studentStatus = useMemo(() => {
    if (!user || user.role === 'ADMIN') return null

    const activeQueue =
      queues.find(
        (q) =>
          q.status === 'ACTIVE' &&
          q.entries.some((e) => e.studentId === user.id)
      ) || null

    if (!activeQueue) return null

    const myEntry = activeQueue.entries.find((e) => e.studentId === user.id) || null
    if (!myEntry) return null

    if (myEntry.status === 'IN_PROGRESS') {
      return {
        queueId: activeQueue.id,
        queueTitle: activeQueue.title,
        entry: myEntry,
        positionAhead: 0,
        estimatedWaitMin: 0,
        isMyTurnNow: true,
        latestAlert: null,
      }
    }

    if (myEntry.status !== 'WAITING') return null

    const waiting = activeQueue.entries.filter((e) => e.status === 'WAITING')
    const waitIdx = waiting.findIndex((e) => e.id === myEntry.id)
    if (waitIdx < 0) return null

    const currentDriver =
      activeQueue.entries.find((e) => e.status === 'IN_PROGRESS') || null

    let currentDriverRemainingMin = 0
    if (currentDriver?.turnStartedAt) {
      const effectiveNowMs = currentDriver.pausedAt
        ? new Date(currentDriver.pausedAt).getTime()
        : nowMs + clockOffsetMs
      const elapsedSec = Math.max(
        0,
        Math.floor(
          (effectiveNowMs - new Date(currentDriver.turnStartedAt).getTime()) / 1000
        ) - (currentDriver.pausedSeconds || 0)
      )
      const remSec = Math.max(0, currentDriver.allocatedSeconds - elapsedSec)
      currentDriverRemainingMin = Math.ceil(remSec / 60)
    }

    const estimatedWaitMin =
      currentDriverRemainingMin + waitIdx * activeQueue.minutesPerTurn

    const latestAlert =
      activeQueue.alerts.find((a) => a.entryId === myEntry.id && !a.acknowledged) || null

    const approaching = waitIdx < 3 || Boolean(latestAlert)
    if (!approaching) return null

    return {
      queueId: activeQueue.id,
      queueTitle: activeQueue.title,
      entry: myEntry,
      positionAhead: waitIdx + 1,
      estimatedWaitMin,
      isMyTurnNow: false,
      latestAlert,
    }
  }, [user, queues, nowMs, clockOffsetMs])

  useEffect(() => {
    if (!studentStatus) return
    const sig = studentStatus.isMyTurnNow
      ? `NOW:${studentStatus.entry.id}`
      : studentStatus.latestAlert
      ? `ALERT:${studentStatus.latestAlert.id}`
      : `POS:${studentStatus.entry.id}:${studentStatus.positionAhead}`

    if (lastNotifiedSigRef.current === sig) return
    lastNotifiedSigRef.current = sig

    const urgent = studentStatus.isMyTurnNow || studentStatus.positionAhead === 1
    const title = studentStatus.isMyTurnNow
      ? 'Your Turn Is Starting Now!'
      : studentStatus.positionAhead === 1
      ? 'You Are UP NEXT (#1 in Line)'
      : `Turn Approaching (#${studentStatus.positionAhead} in Line)`

    const message = studentStatus.isMyTurnNow
      ? `Serial #${studentStatus.entry.serialNo} — Please go to the driving car immediately.`
      : studentStatus.latestAlert
      ? `${studentStatus.latestAlert.message} (Est. wait: ~${studentStatus.estimatedWaitMin} min)`
      : `Serial #${studentStatus.entry.serialNo} — Estimated wait: ~${studentStatus.estimatedWaitMin} min. Get ready!`

    const t = window.setTimeout(() => {
      setToastAlert({ id: sig, title, message, urgent })
      playChime(urgent)
      triggerBrowserNotification(`DriveQueue · ${title}`, message)
    }, 0)

    const hideTimer = window.setTimeout(() => {
      setToastAlert((prev) => (prev?.id === sig ? null : prev))
    }, 9000)

    return () => {
      window.clearTimeout(t)
      window.clearTimeout(hideTimer)
    }
  }, [studentStatus])

  async function dismissBannerAlert() {
    if (studentStatus?.latestAlert) {
      await fetch('/api/alerts/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertId: studentStatus.latestAlert.id }),
      })
      window.dispatchEvent(new Event('drivequeue:force-sync'))
    }
  }

  return (
    <>
      {studentStatus && (
        <div
          className={`sitewide-warning ${
            studentStatus.isMyTurnNow || studentStatus.positionAhead === 1 ? 'urgent' : ''
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="sitewide-warning-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {studentStatus.isMyTurnNow ? <CarFront size={20} /> : <BellRing size={20} />}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                  {studentStatus.isMyTurnNow
                    ? `IT'S YOUR TURN NOW! (Serial #${studentStatus.entry.serialNo})`
                    : studentStatus.positionAhead === 1
                    ? `UP NEXT (#1 in line · Serial #${studentStatus.entry.serialNo}) — Stand by near the car!`
                    : `Turn Coming Up: #${studentStatus.positionAhead} in line (Serial #${studentStatus.entry.serialNo})`}
                </div>
                <div style={{ fontSize: '0.79rem', opacity: 0.9, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={12} />
                    {studentStatus.isMyTurnNow
                      ? 'Active now'
                      : `Estimated wait: ~${studentStatus.estimatedWaitMin} min`}
                  </span>
                  {studentStatus.latestAlert && (
                    <span>· {studentStatus.latestAlert.message}</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <Link href="/" className="btn btn-dark btn-sm">
                View Queue
              </Link>
              {studentStatus.latestAlert && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={dismissBannerAlert}
                >
                  Ack
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {toastAlert && (
        <div
          className={`turn-toast ${toastAlert.urgent ? 'urgent' : ''}`}
          role="alert"
          aria-live="assertive"
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <BellRing size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{toastAlert.title}</div>
              <div style={{ fontSize: '0.8rem', opacity: 0.92, marginTop: 2 }}>
                {toastAlert.message}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToastAlert(null)}
              aria-label="Dismiss notification"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                padding: 2,
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
