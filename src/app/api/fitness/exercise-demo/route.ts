import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  downloadGeneratedPng,
  generateOpenAIImageBase64,
  publicUrlForGeneratedPath,
  uploadGeneratedPng,
} from '@/lib/ai/generate-and-store-image'
import { buildExerciseDemoPrompt, exerciseDemoStoragePath } from '@/lib/fitness/exercise-demo'

export const runtime = 'nodejs'
export const maxDuration = 180

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const name = (request.nextUrl.searchParams.get('name') || '').trim()
  if (!name) {
    return NextResponse.json({ error: 'Exercise name is required.' }, { status: 400 })
  }
  if (name.length > 120) {
    return NextResponse.json({ error: 'Exercise name is too long.' }, { status: 400 })
  }

  const path = exerciseDemoStoragePath(name)
  const cached = await downloadGeneratedPng(path)
  if (cached) {
    return NextResponse.json({
      image_url: publicUrlForGeneratedPath(path),
      cached: true,
      name,
    })
  }

  const b64 = await generateOpenAIImageBase64({
    prompt: buildExerciseDemoPrompt(name),
    size: '1024x1536',
    quality: 'medium',
    userId: user.id,
    module: 'fitness-tracker',
    action: 'generate_exercise_demo',
    route: '/api/fitness/exercise-demo',
    description: `Exercise demonstration image for ${name}`,
    metadata: { exercise: name },
  })
  if (!b64) {
    return NextResponse.json(
      { error: 'Could not generate a demonstration image for this exercise.' },
      { status: 502 }
    )
  }

  const uploaded = await uploadGeneratedPng(path, Buffer.from(b64, 'base64'), true)
  if ('error' in uploaded) {
    return NextResponse.json(
      { error: 'Generated, but could not store the demonstration image.', details: uploaded.error },
      { status: 500 }
    )
  }

  return NextResponse.json({
    image_url: uploaded.publicUrl,
    cached: false,
    name,
  })
}
