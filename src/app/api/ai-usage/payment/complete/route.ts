import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabaseAdmin'
import { verifyOrCapturePayPalOrder } from '@/lib/paypal/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { orderID } = await request.json()
    if (!orderID) {
      return NextResponse.json({ error: 'Missing order ID' }, { status: 400 })
    }

    const captureData = await verifyOrCapturePayPalOrder(orderID)

    if (captureData.status !== 'COMPLETED') {
      return NextResponse.json({ error: 'Payment was not completed' }, { status: 400 })
    }

    const purchaseUnit = captureData.purchase_units?.[0]
    const capture = purchaseUnit?.payments?.captures?.[0]
    const amount = capture?.amount?.value || purchaseUnit?.amount?.value
    const currency = capture?.amount?.currency_code || purchaseUnit?.amount?.currency_code || 'USD'

    const admin = createAdminClient()
    const completedAt = new Date().toISOString()

    const { data: existingPayment } = await admin
      .from('payments')
      .select('id, status')
      .eq('paypal_order_id', orderID)
      .maybeSingle()

    if (existingPayment?.status === 'completed') {
      return NextResponse.json({ success: true, payment: existingPayment })
    }

    if (existingPayment) {
      const { data: updated, error: updateError } = await admin
        .from('payments')
        .update({
          status: 'completed',
          amount,
          currency,
          updated_at: completedAt,
          payment_details: {
            capture: captureData,
            completed_at: completedAt,
          },
        })
        .eq('id', existingPayment.id)
        .select('id, paypal_order_id, amount, currency, status, created_at, updated_at')
        .single()

      if (updateError) {
        throw new Error(updateError.message)
      }

      return NextResponse.json({ success: true, payment: updated })
    }

    const { data: inserted, error: insertError } = await admin
      .from('payments')
      .insert({
        paypal_order_id: orderID,
        amount,
        currency,
        plan_type: 'ai_cost',
        status: 'completed',
        user_email: user.email,
        user_id: user.id,
        payment_details: {
          capture: captureData,
          completed_at: completedAt,
        },
      })
      .select('id, paypal_order_id, amount, currency, status, created_at, updated_at')
      .single()

    if (insertError) {
      throw new Error(insertError.message)
    }

    return NextResponse.json({ success: true, payment: inserted })
  } catch (error: unknown) {
    console.error('[ai-usage/payment/complete]', error)
    const message = error instanceof Error ? error.message : 'Failed to complete payment'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
