import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  createSessionToken,
  getAppBaseUrl,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE_NAME,
} from '@/lib/auth'

export async function GET(request: NextRequest) {
  const baseUrl = getAppBaseUrl(request.url)

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${baseUrl}/login?error=google_not_configured`)
  }

  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const storedState = request.cookies.get(OAUTH_STATE_COOKIE)?.value

  if (!code || !state || !storedState || state !== storedState) {
    return NextResponse.redirect(`${baseUrl}/login?error=invalid_oauth_state`)
  }

  try {
    const redirectUri = `${baseUrl}/api/auth/google/callback`
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${baseUrl}/login?error=oauth_token_failed`)
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string }
    if (!tokenJson.access_token) {
      return NextResponse.redirect(`${baseUrl}/login?error=oauth_token_missing`)
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    })

    if (!profileRes.ok) {
      return NextResponse.redirect(`${baseUrl}/login?error=oauth_profile_failed`)
    }

    const profile = (await profileRes.json()) as {
      email?: string
      email_verified?: boolean
      name?: string
      picture?: string
    }

    if (!profile.email || !profile.email_verified) {
      return NextResponse.redirect(`${baseUrl}/login?error=email_not_verified`)
    }

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: profile.email, mode: 'insensitive' },
      },
    })

    if (!user || !user.isActive) {
      return NextResponse.redirect(
        `${baseUrl}/login?error=unregistered_email&email=${encodeURIComponent(profile.email)}`
      )
    }

    // Update avatar from Google only if currently using generated fallback or empty
    if (profile.picture && (!user.avatarUrl || user.avatarUrl.startsWith('/api/avatar'))) {
      await prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl: profile.picture },
      })
    }

    const sessionToken = await createSessionToken({
      id: user.id,
      role: user.role,
      rollNo: user.rollNo,
    })

    const response = NextResponse.redirect(`${baseUrl}/`)
    response.cookies.delete(OAUTH_STATE_COOKIE)
    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: baseUrl.startsWith('https://'),
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })

    return response
  } catch (err) {
    console.error('Google OAuth callback error:', err)
    return NextResponse.redirect(`${baseUrl}/login?error=oauth_unexpected`)
  }
}
