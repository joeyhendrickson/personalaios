import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateText } from 'ai'
import { env } from '@/lib/env'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { parseAiJsonResponse } from '@/lib/fitness/normalize-nutrition-plan'

const DIET_LABELS: Record<string, string> = {
  whole30: 'Whole30 (30-day whole-foods elimination)',
  keto: 'Ketogenic (high fat, very low carb)',
  high_protein_vegetarian: 'High-Protein Vegetarian',
  gluten_free: 'Gluten-Free',
  vegan: 'Vegan (no animal products)',
  mediterranean: 'Mediterranean',
  pescatarian: 'Pescatarian (vegetarian + fish/seafood)',
  anti_inflammatory: 'Anti-Inflammatory',
  atkins: 'Atkins (phased low-carb)',
  paleo: 'Paleo',
  dash: 'DASH',
  low_carb: 'Low-Carb',
  intermittent_fasting: 'Intermittent Fasting',
  flexitarian: 'Flexitarian',
  raw_food: 'Raw Food',
}

type ShoppingListItem = {
  item: string
  quantity: string
  estimated_cost: string
  store: string
}

type ShoppingList = {
  recommended_store: {
    store: string
    chain?: string
    reason: string
    zipcode: string
  }
  proteins?: ShoppingListItem[]
  vegetables?: ShoppingListItem[]
  fruits?: ShoppingListItem[]
  grains?: ShoppingListItem[]
  dairy?: ShoppingListItem[]
  pantry?: ShoppingListItem[]
  total_estimated_cost?: string
  store_recommendations?: Array<{
    store: string
    reason: string
    estimated_savings?: string
  }>
}

export async function POST(request: NextRequest) {
  try {
    if (!env.OPENAI_API_KEY?.trim()) {
      return NextResponse.json(
        {
          error: 'OpenAI API key not configured',
          details: 'Please add OPENAI_API_KEY to your environment variables',
        },
        { status: 500 }
      )
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const zipcode = String(body.zipcode || '').trim()
    const nutritionPlanId =
      typeof body.nutrition_plan_id === 'string' ? body.nutrition_plan_id : undefined

    if (!/^\d{5}$/.test(zipcode)) {
      return NextResponse.json({ error: 'A valid 5-digit zipcode is required' }, { status: 400 })
    }

    const { data: savedPrefs } = await supabase
      .from('nutrition_preferences')
      .select('diet_type, diet_modifications')
      .eq('user_id', user.id)
      .maybeSingle()

    const planSelect =
      'id, plan_name, diet_type, diet_modifications, meal_plan, daily_calories, protein_grams, carbs_grams, fat_grams, description'

    let plan = null
    if (nutritionPlanId) {
      const { data, error: planError } = await supabase
        .from('nutrition_plans')
        .select(planSelect)
        .eq('user_id', user.id)
        .eq('id', nutritionPlanId)
        .maybeSingle()

      if (planError) {
        return NextResponse.json(
          { error: 'Failed to load nutrition plan', details: planError.message },
          { status: 500 }
        )
      }
      plan = data
    } else {
      const { data, error: planError } = await supabase
        .from('nutrition_plans')
        .select(planSelect)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)

      if (planError) {
        return NextResponse.json(
          { error: 'Failed to load nutrition plan', details: planError.message },
          { status: 500 }
        )
      }
      plan = data?.[0] ?? null
    }

    const dietType = plan?.diet_type || savedPrefs?.diet_type || null
    const dietModifications =
      (Array.isArray(plan?.diet_modifications) && plan.diet_modifications.length > 0
        ? plan.diet_modifications
        : savedPrefs?.diet_modifications) || []

    if (!dietType && dietModifications.length === 0 && !plan?.meal_plan) {
      return NextResponse.json(
        {
          error: 'Save diet preferences or generate a nutrition plan first',
          details:
            'Shopping list generation needs diet preferences and/or an existing nutrition plan.',
        },
        { status: 400 }
      )
    }

    const { data: localStores } = await supabase
      .from('grocery_stores')
      .select('store_name, store_chain, zipcode')
      .eq('zipcode', zipcode)
      .eq('is_active', true)
      .limit(20)

    const shoppingList = await generateShoppingListWithAI({
      zipcode,
      dietType,
      dietModifications,
      plan,
      localStores: localStores || [],
    })

    if (plan?.id) {
      const { data: updatedPlan, error: updateError } = await supabase
        .from('nutrition_plans')
        .update({ shopping_list: shoppingList })
        .eq('id', plan.id)
        .eq('user_id', user.id)
        .select()
        .single()

      if (updateError) {
        console.error('Error saving shopping list to plan:', updateError)
      }

      return NextResponse.json({
        success: true,
        shopping_list: shoppingList,
        recommended_store: shoppingList.recommended_store,
        nutrition_plan_id: plan.id,
        nutrition_plan: updatedPlan ?? { ...plan, shopping_list: shoppingList },
      })
    }

    return NextResponse.json({
      success: true,
      shopping_list: shoppingList,
      recommended_store: shoppingList.recommended_store,
      nutrition_plan_id: null,
    })
  } catch (error) {
    console.error('Error generating shopping list:', error)
    return NextResponse.json(
      {
        error: 'Failed to generate shopping list',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}

async function generateShoppingListWithAI(input: {
  zipcode: string
  dietType: string | null
  dietModifications: string[]
  plan: {
    plan_name?: string
    meal_plan?: unknown
    daily_calories?: number
    protein_grams?: number
    carbs_grams?: number
    fat_grams?: number
    description?: string
  } | null
  localStores: Array<{ store_name?: string; store_chain?: string; zipcode?: string }>
}) {
  const { zipcode, dietType, dietModifications, plan, localStores } = input
  const dietLabel = dietType ? DIET_LABELS[dietType] || dietType : 'No specific diet selected'

  const storeHint =
    localStores.length > 0
      ? `Known stores in zipcode ${zipcode}: ${localStores.map((s) => s.store_name || s.store_chain).join(', ')}`
      : `Research typical grocery chains serving zipcode ${zipcode} (Walmart, Aldi, Costco, Kroger, Safeway, Target, etc.)`

  const prompt = `
Create a ONE-STORE, best-value weekly grocery shopping list for zipcode ${zipcode}.

DIET TYPE: ${dietLabel}
DIET MODIFICATIONS: ${dietModifications.length > 0 ? dietModifications.join(', ') : 'None'}

NUTRITION PLAN CONTEXT:
${
  plan
    ? JSON.stringify(
        {
          plan_name: plan.plan_name,
          daily_calories: plan.daily_calories,
          protein_grams: plan.protein_grams,
          carbs_grams: plan.carbs_grams,
          fat_grams: plan.fat_grams,
          description: plan.description,
          meal_plan: plan.meal_plan,
        },
        null,
        2
      )
    : 'No nutrition plan — derive list from diet preferences only (1 week of staples).'
}

${storeHint}

CRITICAL REQUIREMENTS:
1. Pick exactly ONE store in or near zipcode ${zipcode} that offers the best overall value for this list (prioritize total cart cost, not premium specialty).
2. Every line item MUST use that same store name in the "store" field.
3. All items MUST comply with the diet type and modifications.
4. If a meal plan is provided, cover ingredients for those meals for one week. Otherwise build a sensible weekly staple list for the diet.
5. Use realistic US retail prices for that zipcode area.
6. Include quantities practical for one person for one week unless the meal plan implies otherwise.
7. Do NOT split shopping across multiple stores.

Return JSON only:
{
  "recommended_store": {
    "store": "Store name",
    "chain": "Chain name",
    "reason": "Why this store is best value for this zipcode and list",
    "zipcode": "${zipcode}"
  },
  "proteins": [{"item": "...", "quantity": "...", "estimated_cost": "$X.XX", "store": "Same store name"}],
  "vegetables": [...],
  "fruits": [...],
  "grains": [...],
  "dairy": [...],
  "pantry": [...],
  "total_estimated_cost": "$XX.XX",
  "store_recommendations": [
    {"store": "Same store name", "reason": "Best single-store value for this diet and zipcode", "estimated_savings": "vs typical multi-store shop"}
  ]
}
`

  const { text: aiResponse } = await generateText({
    model: defaultOpenaiModel(),
    messages: [
      {
        role: 'system',
        content:
          'You are an expert grocery budget analyst and nutrition-aware shopper. Build practical, diet-compliant shopping lists optimized for best value at a single store near the user zipcode. Return valid JSON only.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.5,
  })

  let parsed: ShoppingList
  try {
    parsed = parseAiJsonResponse(aiResponse) as ShoppingList
  } catch {
    parsed = buildFallbackShoppingList(zipcode, dietLabel)
  }

  if (!parsed.recommended_store?.store) {
    parsed.recommended_store = {
      store: 'Walmart Supercenter',
      chain: 'Walmart',
      reason: `Best overall value for weekly staples near ${zipcode}`,
      zipcode,
    }
  }

  parsed.recommended_store.zipcode = zipcode
  const storeName = parsed.recommended_store.store

  for (const category of [
    'proteins',
    'vegetables',
    'fruits',
    'grains',
    'dairy',
    'pantry',
  ] as const) {
    const items = parsed[category]
    if (Array.isArray(items)) {
      parsed[category] = items.map((item) => ({ ...item, store: item.store || storeName }))
    }
  }

  if (!parsed.store_recommendations?.length) {
    parsed.store_recommendations = [
      {
        store: storeName,
        reason: parsed.recommended_store.reason,
        estimated_savings: 'Single-store value shop',
      },
    ]
  }

  return parsed
}

function buildFallbackShoppingList(zipcode: string, dietLabel: string): ShoppingList {
  const store = 'Walmart Supercenter'
  return {
    recommended_store: {
      store,
      chain: 'Walmart',
      reason: `Default value option for zipcode ${zipcode}`,
      zipcode,
    },
    proteins: [
      { item: 'Chicken breast', quantity: '2 lbs', estimated_cost: '$8.99', store },
      { item: 'Eggs', quantity: '1 dozen', estimated_cost: '$3.49', store },
    ],
    vegetables: [
      { item: 'Spinach', quantity: '1 bag', estimated_cost: '$2.49', store },
      { item: 'Broccoli', quantity: '2 heads', estimated_cost: '$3.98', store },
    ],
    fruits: [{ item: 'Bananas', quantity: '1 bunch', estimated_cost: '$1.99', store }],
    grains: [{ item: 'Brown rice', quantity: '2 lb bag', estimated_cost: '$2.99', store }],
    dairy: [{ item: 'Greek yogurt', quantity: '32 oz', estimated_cost: '$5.49', store }],
    pantry: [{ item: 'Olive oil', quantity: '16 oz', estimated_cost: '$6.99', store }],
    total_estimated_cost: '$35.42',
    store_recommendations: [
      {
        store,
        reason: `Best-value single-store shop for ${dietLabel} near ${zipcode}`,
        estimated_savings: 'Consolidated trip',
      },
    ],
  }
}
