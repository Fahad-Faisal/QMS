import { NextResponse } from 'next/server'
import { getCurrentUser, isGoogleOAuthConfigured } from '@/lib/auth'

export async function GET() {
  const user = await getCurrentUser()
  return NextResponse.json({
    user,
    googleOAuthEnabled: isGoogleOAuthConfigured(),
    demoLoginEnabled: process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN !== 'false',
  })
}
