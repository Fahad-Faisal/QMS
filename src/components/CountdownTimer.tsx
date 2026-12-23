'use client'

import { useEffect, useState } from 'react'
import { formatDuration } from '@/lib/types'

interface CountdownTimerProps {
  turnStartedAt: string
  allocatedSeconds: number
  clockOffsetMs?: number
  compact?: boolean
}

export function CountdownTimer({
  turnStartedAt,
  allocatedSeconds,
  clockOffsetMs = 0,
  compact = false,
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs)

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs)
    }, 250)
    return () => window.clearInterval(id)
  }, [clockOffsetMs])

  const startMs = new Date(turnStartedAt).getTime()
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000))
  const remainingSeconds = allocatedSeconds - elapsedSeconds
  const isOvertime = remainingSeconds < 0
  const isWarning = !isOvertime && remainingSeconds <= 60

  const stateClass = isOvertime ? 'overtime' : isWarning ? 'warn' : 'ok'
  const pct = Math.min(100, Math.max(0, (elapsedSeconds / Math.max(1, allocatedSeconds)) * 100))

  if (compact) {
    return (
      <span
        className={`mono`}
        style={{
          fontWeight: 700,
          color: isOvertime ? '#dc2626' : isWarning ? '#d97706' : '#059669',
        }}
      >
        {formatDuration(remainingSeconds)}
      </span>
    )
  }

  return (
    <div>
      <div className={`timer-digits ${stateClass}`}>
        {formatDuration(remainingSeconds)}
      </div>
      <div
        style={{
          fontSize: '0.8rem',
          marginTop: 4,
          color: isOvertime ? '#fca5a5' : 'rgba(255,255,255,0.72)',
          fontWeight: 600,
        }}
      >
        {isOvertime ? (
          <>
            OVERTIME (+{formatDuration(Math.abs(remainingSeconds))} beyond{' '}
            {formatDuration(allocatedSeconds)})
          </>
        ) : (
          <>
            Elapsed {formatDuration(elapsedSeconds)} / {formatDuration(allocatedSeconds)}
          </>
        )}
      </div>
      <div className="progress-track" aria-hidden="true">
        <div
          className="progress-fill"
          style={{
            width: `${pct}%`,
            background: isOvertime ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981',
          }}
        />
      </div>
    </div>
  )
}
