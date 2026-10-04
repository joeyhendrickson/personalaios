import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  loadTaxAdvisorSettings,
  saveTaxAdvisorSettings,
  TAX_ADVISOR_MIGRATION_ERROR,
} from '@/lib/budget/tax-advisor/settings'
import { parseSettings } from '@/lib/budget/tax-advisor/validate'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { settings, lastReport, missingTable } = await loadTaxAdvisorSettings(supabase, user.id)
  if (missingTable) {
    return NextResponse.json(
      { error: TAX_ADVISOR_MIGRATION_ERROR, settings, last_report: lastReport },
      { status: 409 }
    )
  }
  return NextResponse.json({ success: true, settings, last_report: lastReport })
}

export async function PUT(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const parsed = parseSettings(body)
  const saved = await saveTaxAdvisorSettings(supabase, user.id, parsed)
  if (saved.error) {
    const status = saved.error.includes('103_budget_tax_advisor') ? 409 : 500
    return NextResponse.json({ error: saved.error }, { status })
  }
  return NextResponse.json({ success: true, settings: saved.settings })
}
