import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { getAppBaseUrl, isGoogleOAuthConfigured, OAUTH_STATE_COOKIE } from '@/lib/auth'

export async function GET(request: Request) {
  const baseUrl = getAppBaseUrl(request.url)

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${baseUrl}/login?error=google_not_configured`)
  }

  const state = crypto.randomBytes(24).toString('hex')
  const redirectUri = `${baseUrl}/api/auth/google/callback`

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })

  const response = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  )

  const isHttps = baseUrl.startsWith('https://')
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 600,
  })

  return response
}
