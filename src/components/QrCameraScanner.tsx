'use client'

import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Camera, CameraOff } from 'lucide-react'

interface QrCameraScannerProps {
  onScanToken: (token: string) => void
}

function extractToken(rawValue: string): string {
  const trimmed = rawValue.trim()
  try {
    const url = new URL(trimmed)
    const tokenParam = url.searchParams.get('token')
    if (tokenParam) return tokenParam.trim()
  } catch {
    // Not a URL; treat as raw token
  }
  return trimmed
}

export function QrCameraScanner({ onScanToken }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [active, setActive] = useState(false)
  const [cameraError, setCameraError] = useState('')

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let stream: MediaStream | null = null
    let rafId = 0

    async function startCamera() {
      setCameraError('')
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraError('Camera access is not supported in this browser. Use your phone camera app to scan the QR link directly.')
          setActive(false)
          return
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }

        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()

        const scanLoop = () => {
          if (cancelled) return
          const v = videoRef.current
          const c = canvasRef.current
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth
            c.height = v.videoHeight
            const ctx = c.getContext('2d', { willReadFrequently: true })
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height)
              const imgData = ctx.getImageData(0, 0, c.width, c.height)
              const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              })
              if (decoded && decoded.data) {
                const token = extractToken(decoded.data)
                if (token) {
                  setActive(false)
                  onScanToken(token)
                  return
                }
              }
            }
          }
          rafId = window.requestAnimationFrame(scanLoop)
        }

        rafId = window.requestAnimationFrame(scanLoop)
      } catch {
        setCameraError('Unable to access camera. Please allow camera permission or scan using your phone camera app.')
        setActive(false)
      }
    }

    startCamera()

    return () => {
      cancelled = true
      if (rafId) window.cancelAnimationFrame(rafId)
      if (stream) {
        stream.getTracks().forEach((t) => t.stop())
      }
    }
  }, [active, onScanToken])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {!active ? (
        <button
          type="button"
          className="btn btn-dark btn-lg"
          onClick={() => setActive(true)}
          style={{ width: '100%' }}
        >
          <Camera size={18} />
          <span>Open Camera to Scan QR Code</span>
        </button>
      ) : (
        <div
          style={{
            borderRadius: 14,
            overflow: 'hidden',
            border: '2px solid var(--primary)',
            background: '#0f172a',
            position: 'relative',
          }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }}
          />
          <canvas ref={canvasRef} style={{ display: 'none' }} />
          <div
            style={{
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: '#fff',
              fontSize: '0.8rem',
            }}
          >
            <span>Point camera at the Admin/Captain QR code</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setActive(false)}
            >
              <CameraOff size={14} />
              <span>Stop</span>
            </button>
          </div>
        </div>
      )}

      {cameraError && (
        <div
          style={{
            padding: '9px 12px',
            borderRadius: 10,
            background: 'var(--amber-soft)',
            border: '1px solid var(--amber-border)',
            color: '#92400e',
            fontSize: '0.82rem',
          }}
        >
          {cameraError}
        </div>
      )}
    </div>
  )
}
