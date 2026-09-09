import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'

async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }

  const { data: adminUser, error: adminError } = await supabase
    .from('admin_users')
    .select('id')
    .eq('email', user.email)
    .eq('is_active', true)
    .maybeSingle()

  if (adminError || !adminUser) {
    return { error: NextResponse.json({ error: 'Admin access required' }, { status: 403 }) }
  }

  const serviceSupabase = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  )

  return { serviceSupabase }
}

export async function GET() {
  try {
    const admin = await requireAdmin()
    if ('error' in admin && admin.error) return admin.error

    const { data, error } = await admin.serviceSupabase
      .from('google_health_access_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) {
      if (error.code === '42P01') {
        return NextResponse.json({ requests: [], tableMissing: true })
      }
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ requests: data ?? [] })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin()
    if ('error' in admin && admin.error) return admin.error

    const body = await request.json()
    const id = typeof body.id === 'string' ? body.id : ''
    const status = typeof body.status === 'string' ? body.status : ''

    if (!id || !['approved', 'dismissed', 'pending'].includes(status)) {
      return NextResponse.json({ error: 'Invalid request id or status' }, { status: 400 })
    }

    const { data, error } = await admin.serviceSupabase
      .from('google_health_access_requests')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ request: data })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
