import { cookies } from 'next/headers'
import { SignJWT, jwtVerify } from 'jose'
import { prisma } from './prisma'
import type { UserRole, ShiftType, Gender } from '@prisma/client'

export const SESSION_COOKIE_NAME = 'dq_session'
export const OAUTH_STATE_COOKIE = 'dq_oauth_state'

export interface SessionUser {
  id: string
  rollNo: string
  name: string
  fatherName?: string | null
  phone: string
  email: string | null
  avatarUrl: string | null
  gender: Gender
  shift: ShiftType
  role: UserRole
  isActive: boolean
}

export function getDefaultUserPassword(): string {
  return process.env.DEFAULT_USER_PASSWORD || '123456'
}

export function getPhoneCandidates(raw: string): string[] {
  const trimmed = raw.trim()
  const digits = trimmed.replace(/[^\d]/g, '')
  const set = new Set<string>()
  if (trimmed) set.add(trimmed)
  if (digits) {
    set.add(digits)
    if (digits.startsWith('880') && digits.length >= 11) {
      set.add(digits.slice(2)) // e.g. 015...
      set.add(`+${digits}`)
    } else if (digits.startsWith('0') && digits.length === 11) {
      set.add(`+88${digits}`)
      set.add(`88${digits}`)
    }
  }
  return Array.from(set)
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || 'drivequeue-fallback-dev-secret-do-not-use-in-prod'
  return new TextEncoder().encode(secret)
}

export async function createSessionToken(user: { id: string; role: UserRole; rollNo: string }) {
  return new SignJWT({
    sub: user.id,
    role: user.role,
    rollNo: user.rollNo,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey())
}

export async function verifySessionToken(token: string): Promise<{ sub: string; role: UserRole; rollNo: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey())
    if (!payload.sub || typeof payload.sub !== 'string') return null
    return {
      sub: payload.sub,
      role: (payload.role as UserRole) || 'STUDENT',
      rollNo: (payload.rollNo as string) || '',
    }
  } catch {
    return null
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value
    if (!token) return null

    const verified = await verifySessionToken(token)
    if (!verified) return null

    const user = await prisma.user.findUnique({
      where: { id: verified.sub },
      select: {
        id: true,
        rollNo: true,
        name: true,
        phone: true,
        email: true,
        avatarUrl: true,
        gender: true,
        shift: true,
        role: true,
        isActive: true,
      },
    })

    if (!user || !user.isActive) return null
    return user
  } catch {
    return null
  }
}

export async function requireAdmin(): Promise<{ user: SessionUser } | { error: string; status: number }> {
  const user = await getCurrentUser()
  if (!user) {
    return { error: 'Authentication required. Please sign in as Admin.', status: 401 }
  }
  if (user.role !== 'ADMIN') {
    return { error: 'Forbidden. Only Admin can perform this action.', status: 403 }
  }
  return { user }
}

export async function requireQueueManager(): Promise<
  { user: SessionUser } | { error: string; status: number }
> {
  const user = await getCurrentUser()
  if (!user) {
    return { error: 'Authentication required. Please sign in first.', status: 401 }
  }
  if (user.role !== 'ADMIN' && user.role !== 'MODERATOR') {
    return { error: 'Forbidden. Only Admin or Moderator can manage the queue.', status: 403 }
  }
  return { user }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

export function getAppBaseUrl(requestUrl?: string): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`
  }
  if (requestUrl) {
    const u = new URL(requestUrl)
    return `${u.protocol}//${u.host}`
  }
  return 'http://localhost:3000'
}
