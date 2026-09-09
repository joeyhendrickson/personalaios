import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabaseAdmin'
import { AI_COST_PAYPAL_PAYEE_EMAIL } from '@/lib/ai/ai-cost-display'
import { getUserAiCostBalance } from '@/lib/ai/ai-cost-balance'
import { getPayPalAccessToken, getPayPalApiBase } from '@/lib/paypal/server'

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

    const body = await request.json().catch(() => ({}))
    const requestedAmount = Number(body.amount)
    const admin = createAdminClient()
    const balance = await getUserAiCostBalance(admin, user.id)

    if (balance.amountDueUsd <= 0) {
      return NextResponse.json({ error: 'No AI usage balance is due' }, { status: 400 })
    }

    if (
      !Number.isFinite(requestedAmount) ||
      Math.abs(requestedAmount - balance.amountDueUsd) > 0.01
    ) {
      return NextResponse.json(
        { error: 'Payment amount does not match your current balance' },
        { status: 400 }
      )
    }

    const price = balance.amountDueUsd.toFixed(2)
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://lifestacks.ai'
    const accessToken = await getPayPalAccessToken()

    const orderResponse = await fetch(`${getPayPalApiBase()}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            amount: {
              currency_code: 'USD',
              value: price,
            },
            description: `LifeStacks AI usage — ${user.email}`,
            custom_id: `ai_cost_${user.id}_${Date.now()}`,
          },
        ],
        application_context: {
          brand_name: 'Life Stacks',
          landing_page: 'NO_PREFERENCE',
          user_action: 'PAY_NOW',
          return_url: `${appUrl}/dashboard/ai-usage?payment=success`,
          cancel_url: `${appUrl}/dashboard/ai-usage?payment=cancelled`,
          shipping_preference: 'NO_SHIPPING',
        },
      }),
    })

    const orderData = await orderResponse.json()

    if (!orderResponse.ok) {
      console.error('PayPal AI cost order creation failed:', orderData)
      throw new Error(
        orderData.message || orderData.details?.[0]?.description || 'Failed to create PayPal order'
      )
    }

    const { error: pendingError } = await admin.from('payments').insert({
      paypal_order_id: orderData.id,
      amount: price,
      currency: 'USD',
      plan_type: 'ai_cost',
      status: 'pending',
      user_email: user.email,
      user_id: user.id,
      payment_details: {
        type: 'ai_cost',
        payee_email: AI_COST_PAYPAL_PAYEE_EMAIL,
        estimated_total_usd: balance.estimatedTotalUsd,
        paid_total_before_usd: balance.paidTotalUsd,
        amount_due_usd: balance.amountDueUsd,
      },
    })

    if (pendingError) {
      console.error('Failed to log pending AI cost payment:', pendingError)
    }

    return NextResponse.json({
      orderID: orderData.id,
      order: orderData,
    })
  } catch (error: unknown) {
    console.error('Failed to create AI cost order:', error)
    const message = error instanceof Error ? error.message : 'Failed to create order'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
