import { NextRequest } from 'next/server'

const PALETTES = [
  ['#0F766E', '#CCFBF1'],
  ['#1D4ED8', '#DBEAFE'],
  ['#B45309', '#FEF3C7'],
  ['#0369A1', '#E0F2FE'],
  ['#047857', '#D1FAE5'],
  ['#BE123C', '#FFE4E6'],
  ['#4338CA', '#E0E7FF'],
  ['#0F172A', '#E2E8F0'],
]

function hashString(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0
  }
  return h
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const name = searchParams.get('name') || 'Driver'
  const roll = searchParams.get('roll') || 'DL'
  const role = searchParams.get('role') || 'STUDENT'

  const parts = name.trim().split(/\s+/)
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase()

  const idx = hashString(roll + name) % PALETTES.length
  const [fg, bg] = role === 'ADMIN' ? ['#0F172A', '#FDE68A'] : PALETTES[idx]

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <rect width="96" height="96" rx="24" fill="${bg}"/>
  <circle cx="48" cy="48" r="42" fill="none" stroke="${fg}" stroke-opacity="0.14" stroke-width="2"/>
  <text x="48" y="54" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="32" font-weight="700" fill="${fg}">${initials}</text>
</svg>`

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  })
}
