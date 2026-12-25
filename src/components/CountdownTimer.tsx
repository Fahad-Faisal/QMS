'use client'

import { useEffect, useState } from 'react'
import { formatDuration } from '@/lib/types'

interface CountdownTimerProps {
  turnStartedAt: string
  allocatedSeconds: number
  pausedAt?: string | null
  pausedSeconds?: number
  clockOffsetMs?: number
  compact?: boolean
}

export function CountdownTimer({
  turnStartedAt,
  allocatedSeconds,
  pausedAt = null,
  pausedSeconds = 0,
  clockOffsetMs = 0,
  compact = false,
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs)
  const isPaused = Boolean(pausedAt)

  useEffect(() => {
    if (isPaused) return
    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs)
    }, 250)
    return () => window.clearInterval(id)
  }, [clockOffsetMs, isPaused])

  const startMs = new Date(turnStartedAt).getTime()
  const effectiveNowMs = pausedAt ? new Date(pausedAt).getTime() : nowMs
  const elapsedSeconds = Math.max(
    0,
    Math.floor((effectiveNowMs - startMs) / 1000) - pausedSeconds
  )
  const remainingSeconds = allocatedSeconds - elapsedSeconds
  const isOvertime = remainingSeconds < 0
  const isWarning = !isOvertime && remainingSeconds <= 60

  const stateClass = isPaused
    ? 'warn'
    : isOvertime
    ? 'overtime'
    : isWarning
    ? 'warn'
    : 'ok'
  const pct = Math.min(100, Math.max(0, (elapsedSeconds / Math.max(1, allocatedSeconds)) * 100))

  if (compact) {
    return (
      <span
        className="mono"
        style={{
          fontWeight: 700,
          color: isPaused
            ? '#d97706'
            : isOvertime
            ? '#dc2626'
            : isWarning
            ? '#d97706'
            : '#059669',
        }}
      >
        {formatDuration(remainingSeconds)}
        {isPaused ? ' (PAUSED)' : ''}
      </span>
    )
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        {isPaused && (
          <span
            className="badge badge-amber"
            style={{ fontSize: '0.78rem', padding: '4px 10px' }}
          >
            TIMER PAUSED
          </span>
        )}
        <div className={`timer-digits ${stateClass}`}>
          {formatDuration(remainingSeconds)}
        </div>
      </div>
      <div
        style={{
          fontSize: '0.8rem',
          marginTop: 4,
          color: isPaused
            ? '#fde68a'
            : isOvertime
            ? '#fca5a5'
            : 'rgba(255,255,255,0.72)',
          fontWeight: 600,
        }}
      >
        {isPaused ? (
          <>
            Paused at {formatDuration(elapsedSeconds)} elapsed (incident hold)
          </>
        ) : isOvertime ? (
          <>
            OVERTIME (+{formatDuration(Math.abs(remainingSeconds))} beyond{' '}
            {formatDuration(allocatedSeconds)})
          </>
        ) : (
          <>
            Elapsed {formatDuration(elapsedSeconds)} / {formatDuration(allocatedSeconds)}
            {pausedSeconds > 0 ? ` · ${formatDuration(pausedSeconds)} paused` : ''}
          </>
        )}
      </div>
      <div className="progress-track" aria-hidden="true">
        <div
          className="progress-fill"
          style={{
            width: `${pct}%`,
            background: isPaused
              ? '#f59e0b'
              : isOvertime
              ? '#ef4444'
              : isWarning
              ? '#f59e0b'
              : '#10b981',
          }}
        />
      </div>
    </div>
  )
}
