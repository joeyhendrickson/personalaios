'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Upload,
  Camera,
  Target,
  Dumbbell,
  Activity,
  TrendingUp,
  Calendar,
  Utensils,
  Heart,
  Zap,
  CheckCircle,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
  User,
  Settings,
  BarChart3,
  Clock,
  Star,
  Plus,
  Edit,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Save,
  X,
  ChevronRight,
  ChevronDown,
  Info,
  Lightbulb,
  Award,
  Timer,
  MapPin,
  Weight,
  Ruler,
  Droplets,
  Flame,
  Sparkles,
  Download,
  ShoppingCart,
} from 'lucide-react'
import WorkoutPlanModal from '@/components/fitness-tracker/WorkoutPlanModal'
import BiometricsSection, {
  type FitnessBiometricRow,
} from '@/components/fitness-tracker/BiometricsSection'
import BiometricsOverview from '@/components/fitness-tracker/BiometricsOverview'
import FitnessProgressPanel from '@/components/fitness-tracker/FitnessProgressPanel'
import StrengthGrowthChart from '@/components/fitness-tracker/StrengthGrowthChart'
import PlanActionSuggestions from '@/components/fitness-tracker/PlanActionSuggestions'
import {
  computeStrengthStatsFingerprint,
  type StrengthGrowthStatPoint,
} from '@/lib/fitness/strength-growth-fingerprint'
import {
  activeDashboardContextFromRows,
  type DashboardContextItem,
} from '@/lib/fitness/dashboard-context'

interface BodyPhoto {
  id: string
  photo_url: string
  photo_type: 'front' | 'side' | 'back'
  height_inches?: number
  weight_lbs?: number
  uploaded_at: string
  analysis_data?: any
  target_areas: string[]
  body_type_goal?: string
  is_primary: boolean
}

interface FitnessGoal {
  id: string
  goal_type: string
  target_body_type?: string
  target_weight?: number
  current_weight?: number
  target_areas: string[]
  timeline_weeks: number
  priority_level: string
  description?: string
  is_active: boolean
  completed_at?: string | null
}

interface FutureState {
  id: string
  image_url: string
  timeframe_months: number
  source_photo_ids?: string[]
  prompt?: string
  created_at: string
}

function isFutureStatePersisted(fs: FutureState): boolean {
  return !fs.id.startsWith('temp-')
}

interface FitnessStat {
  id: string
  stat_type: 'cardio' | 'strength' | 'flexibility' | 'endurance'
  exercise_name: string
  measurement_value: number
  measurement_unit: string
  rep_range?: string
  notes?: string
  recorded_at: string
}

interface WorkoutPlan {
  id: string
  plan_name: string
  plan_type: string
  difficulty_level: string
  duration_weeks: number
  frequency_per_week: number
  target_areas: string[]
  goals_supported?: string[]
  description?: string
  weekly_structure?: {
    [key: string]: {
      focus: string
      duration_minutes: number
      exercises: Array<{
        exercise_id: string
        exercise_name: string
        sets: number
        reps: string
        weight_suggestion?: number
        rest_seconds: number
        order_index: number
        notes?: string
      }>
    }
  }
  progression_strategy?: {
    [key: string]: string
  }
  workout_plan_exercises?: Array<{
    day_of_week: number | null
    sets?: number | null
    reps?: string | null
    weight_suggestion?: number | null
    rest_seconds?: number | null
    order_index?: number | null
    notes?: string | null
    exercise_id?: string | null
    exercises?: { name?: string | null } | null
  }>
  is_active: boolean
  is_ai_generated: boolean
  created_at?: string
}

interface NutritionPlan {
  id: string
  plan_name: string
  plan_type: string
  diet_type?: string
  diet_modifications?: string[]
  daily_calories?: number
  protein_grams?: number
  carbs_grams?: number
  fat_grams?: number
  description?: string
  meal_plan?: Record<
    string,
    { breakfast?: string; lunch?: string; dinner?: string; snacks?: string[] | string }
  >
  shopping_list?: Record<string, unknown>
  recommendations?: Record<string, unknown>
  is_active: boolean
  is_ai_generated: boolean
  created_at?: string
}

interface StrengthGrowthSnapshot {
  id: string
  stats_fingerprint: string
  chart_data: StrengthGrowthStatPoint[]
  exercise_count: number
  stat_count: number
  created_at: string
}

export default function FitnessTrackerModule() {
  const [activeTab, setActiveTab] = useState<
    'overview' | 'body-analysis' | 'goals' | 'stats' | 'workouts' | 'nutrition' | 'progress'
  >('overview')
  const [bodyPhotos, setBodyPhotos] = useState<BodyPhoto[]>([])
  const [fitnessGoals, setFitnessGoals] = useState<FitnessGoal[]>([])
  const [fitnessStats, setFitnessStats] = useState<FitnessStat[]>([])
  const [workoutPlans, setWorkoutPlans] = useState<WorkoutPlan[]>([])
  const [nutritionPlans, setNutritionPlans] = useState<NutritionPlan[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showImageUpload, setShowImageUpload] = useState(false)
  const [showGoalForm, setShowGoalForm] = useState(false)
  const [editingGoal, setEditingGoal] = useState<FitnessGoal | null>(null)
  const [goalsView, setGoalsView] = useState<'active' | 'completed'>('active')
  const [showStatsForm, setShowStatsForm] = useState(false)
  const [selectedTargetAreas, setSelectedTargetAreas] = useState<string[]>([])
  const [selectedBodyType, setSelectedBodyType] = useState<string>('')
  const [successMessage, setSuccessMessage] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [selectedDietType, setSelectedDietType] = useState<string>('')
  const [selectedModifications, setSelectedModifications] = useState<string[]>([])
  const [customModifications, setCustomModifications] = useState<string[]>([''])
  const [dietPrefsLoaded, setDietPrefsLoaded] = useState(false)
  const [savingDietPrefs, setSavingDietPrefs] = useState(false)
  const [selectedDietLongDescription, setSelectedDietLongDescription] = useState<string>('')
  const [zipcode, setZipcode] = useState<string>('')
  const [selectedShoppingPlanId, setSelectedShoppingPlanId] = useState<string>('')
  const [generatedShoppingList, setGeneratedShoppingList] = useState<Record<
    string,
    unknown
  > | null>(null)
  const [generatingShoppingList, setGeneratingShoppingList] = useState(false)
  const [heightInches, setHeightInches] = useState<string>('')
  const [weightLbs, setWeightLbs] = useState<string>('')
  const [editingStat, setEditingStat] = useState<FitnessStat | null>(null)
  const [showEditStatForm, setShowEditStatForm] = useState(false)
  const [showStrengthGrowth, setShowStrengthGrowth] = useState(false)
  const [growthSnapshots, setGrowthSnapshots] = useState<StrengthGrowthSnapshot[]>([])
  const [activeGrowthSnapshot, setActiveGrowthSnapshot] = useState<StrengthGrowthSnapshot | null>(
    null
  )
  const [growthChartCached, setGrowthChartCached] = useState(false)
  const [loadingGrowthChart, setLoadingGrowthChart] = useState(false)
  const [editingNutritionPlan, setEditingNutritionPlan] = useState<NutritionPlan | null>(null)
  const [expandedPhotoId, setExpandedPhotoId] = useState<string | null>(null)
  const [futureStates, setFutureStates] = useState<FutureState[]>([])
  const [futureTimeframe, setFutureTimeframe] = useState<number>(6)
  const [generatingFuture, setGeneratingFuture] = useState(false)
  const [savingFutureStateId, setSavingFutureStateId] = useState<string | null>(null)
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null)
  const [showExerciseModal, setShowExerciseModal] = useState(false)
  const [dashboardGoals, setDashboardGoals] = useState<DashboardContextItem[]>([])
  const [biometrics, setBiometrics] = useState<FitnessBiometricRow[]>([])
  const [workoutModalOpen, setWorkoutModalOpen] = useState(false)
  const [modalWorkoutPlan, setModalWorkoutPlan] = useState<WorkoutPlan | null>(null)
  const [generatingWorkoutPlan, setGeneratingWorkoutPlan] = useState(false)

  // Available options
  const bodyTypes = [
    'Ectomorph (Naturally thin, hard to gain muscle)',
    'Mesomorph (Athletic, gains muscle easily)',
    'Endomorph (Naturally larger, gains weight easily)',
    'Athletic (Well-defined muscles)',
    'Lean (Low body fat, defined)',
    'Muscular (High muscle mass)',
    'Toned (Moderate muscle, low fat)',
  ]

  const targetAreas = [
    'Chest',
    'Shoulders',
    'Arms',
    'Back',
    'Abs',
    'Legs',
    'Glutes',
    'Calves',
    'Full Body',
  ]

  const goalTypes = [
    'Weight Loss',
    'Muscle Gain',
    'Endurance',
    'Strength',
    'Flexibility',
    'Body Recomposition',
    'General Fitness',
  ]

  const statTypes = [
    {
      type: 'cardio',
      exercises: [
        'Running (1 mile)',
        'Running (1/2 mile)',
        'Running (1/4 mile)',
        'Cycling',
        'Swimming',
      ],
    },
    {
      type: 'strength',
      exercises: [
        'Bench Press',
        'Squat',
        'Deadlift',
        'Pull-ups',
        'Push-ups',
        'Military Press',
        'Bicep Curls',
        'Sit-ups',
      ],
    },
    {
      type: 'flexibility',
      exercises: ['Sit and Reach', 'Shoulder Flexibility', 'Hip Flexibility'],
    },
    { type: 'endurance', exercises: ['Plank Hold', 'Wall Sit', 'Burpees'] },
  ]

  const dietTypes = [
    {
      value: 'whole30',
      label: 'Whole30',
      description: '30-day elimination diet focusing on whole foods',
    },
    { value: 'keto', label: 'Ketogenic', description: 'High-fat, low-carb diet for ketosis' },
    {
      value: 'high_protein_vegetarian',
      label: 'High-Protein Vegetarian',
      description: 'Plant-based diet with emphasis on protein',
    },
    {
      value: 'gluten_free',
      label: 'Gluten-Free',
      description: 'Eliminates gluten-containing foods',
    },
    {
      value: 'vegan',
      label: 'Vegan',
      description: 'Plant-based diet excluding all animal products',
    },
    {
      value: 'mediterranean',
      label: 'Mediterranean',
      description: 'Heart-healthy diet rich in olive oil, fish, and vegetables',
    },
    {
      value: 'pescatarian',
      label: 'Pescatarian',
      description: 'Vegetarian diet that includes fish and seafood',
    },
    {
      value: 'anti_inflammatory',
      label: 'Anti-Inflammatory',
      description: 'Focuses on foods that reduce inflammation',
    },
    { value: 'atkins', label: 'Atkins', description: 'Low-carb diet with phases' },
    { value: 'paleo', label: 'Paleo', description: 'Based on presumed ancient human diet' },
    { value: 'dash', label: 'DASH', description: 'Dietary Approaches to Stop Hypertension' },
    { value: 'low_carb', label: 'Low-Carb', description: 'Reduces carbohydrate intake' },
    {
      value: 'intermittent_fasting',
      label: 'Intermittent Fasting',
      description: 'Cycling between eating and fasting periods',
    },
    {
      value: 'flexitarian',
      label: 'Flexitarian',
      description: 'Mostly vegetarian with occasional meat',
    },
    { value: 'raw_food', label: 'Raw Food', description: 'Uncooked, unprocessed foods' },
  ]

  const dietLongDescriptions: Record<string, string> = {
    whole30:
      'Included foods: meat, seafood, eggs, vegetables, fruit, natural fats (olive oil, avocado), herbs/spices. Excludes: added sugar, alcohol, grains, legumes, dairy, most additives.',
    keto: 'Included foods: meat, fish, eggs, low-carb vegetables, olive oil, avocado, nuts/seeds, full-fat dairy (if tolerated). Limits: grains, sugar, most fruit, starchy vegetables.',
    high_protein_vegetarian:
      'Included foods: beans, lentils, chickpeas, tofu, tempeh, edamame, Greek yogurt or cottage cheese and other dairy (if you include them), eggs (if you include them), seitan as an option for some meal plans, quinoa and pseudograins paired with plants, nuts and seeds, plenty of vegetables. Goal: repeat protein across meals/snacks—about a palm-sized plant protein portion plus balanced carbs/fats so you hit your targets without relying on meat or fish.',
    gluten_free:
      'Included foods: all naturally gluten-free whole foods—fruits, vegetables, eggs, dairy, fish/meat/poultry if you eat them, legumes (check sauces and labels), potatoes, rice, corn, quinoa, buckwheat, certified gluten-free oats if they work for you, nuts/seeds. Avoid wheat, barley, rye, malt, and triticale (read labels on sauces, soups, dressings, and processed foods due to hidden gluten and cross-contact).',
    anti_inflammatory:
      'Typically emphasizes vegetables (especially leafy and colorful kinds), berries, whole grains where tolerated, fatty fish such as salmon or sardines if you eat seafood, olive oil and other unsaturated fats, nuts, beans, and herbs/spices often used include turmeric and ginger patterns. Usually leans toward fewer fried foods, less refined sugar, and less ultra-processed meat—but this is guidance, not a diagnosis; tune it to foods you tolerate and enjoy.',
    vegan:
      'Included foods: vegetables, fruit, beans/lentils, tofu/tempeh, whole grains, nuts/seeds, plant oils. Focus on protein and micronutrients (B12, iron, omega-3).',
    mediterranean:
      'Included foods: olive oil, fish/seafood, vegetables, legumes, whole grains, nuts, fruit, yogurt/cheese (optional), herbs. Limits: ultra-processed foods and added sugars.',
    pescatarian:
      'Included foods: fish/seafood, vegetables, fruit, legumes, whole grains, nuts/seeds, eggs/dairy (optional). Excludes: meat/poultry.',
    atkins:
      'Included foods: proteins, non-starchy vegetables, healthy fats; carbs increase across phases. Limits: sugar and refined carbs, especially early phases.',
    paleo:
      'Included foods: meat, fish, eggs, vegetables, fruit, nuts/seeds, natural fats. Excludes: grains, most dairy, legumes, refined sugar.',
    dash: 'Included foods: vegetables, fruit, whole grains, lean proteins, low-fat dairy, beans, nuts. Emphasizes sodium reduction and steady energy.',
    low_carb:
      'Included foods: protein, non-starchy vegetables, healthy fats, limited whole-food carbs. Limits: refined grains, sugary foods, and large starch portions.',
    intermittent_fasting:
      'Included foods: your normal food choices, but within an eating window (e.g., 8 hours). Focus on protein, fiber, and hydration to support the fasting schedule.',
    flexitarian:
      'Included foods: mostly plant-based meals with occasional meat/fish. Emphasizes legumes, vegetables, whole grains, and simple proteins when included.',
    raw_food:
      'Included foods: raw fruits/vegetables, nuts/seeds, sprouted grains/legumes (if used), cold-pressed oils. Avoids cooked foods; focus on variety and adequate protein.',
  }

  const dietModifications = [
    'Allow alcohol (beer, wine, spirits)',
    'Include dairy products',
    'Allow processed foods occasionally',
    'Include soy products',
    'Allow artificial sweeteners',
    'Include nightshade vegetables',
    'Allow caffeine',
    'Include legumes and beans',
    'Allow refined grains occasionally',
    'Include nuts and seeds',
    'Allow dark chocolate',
    'Include fermented foods',
    'Allow condiments and sauces',
    'Include tropical fruits',
    'Allow meal replacement shakes',
  ]

  const getAllDietModifications = () => {
    const custom = customModifications.map((m) => m.trim()).filter((m) => m.length > 0)
    return [...selectedModifications, ...custom]
  }

  useEffect(() => {
    loadFitnessData()
  }, [])

  useEffect(() => {
    try {
      const saved = localStorage.getItem('fitness_tracker_zipcode')
      if (saved) setZipcode(saved)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (!selectedShoppingPlanId && nutritionPlans.length > 0) {
      setSelectedShoppingPlanId(nutritionPlans[0].id)
    }
  }, [nutritionPlans, selectedShoppingPlanId])

  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get('tab')
    const allowed = [
      'overview',
      'body-analysis',
      'goals',
      'stats',
      'workouts',
      'nutrition',
      'progress',
    ] as const
    if (tab && (allowed as readonly string[]).includes(tab)) {
      setActiveTab(tab as (typeof allowed)[number])
    }
  }, [])

  const loadFitnessData = async () => {
    setIsLoading(true)
    try {
      // Load all fitness data
      const [
        photosRes,
        goalsRes,
        statsRes,
        workoutsRes,
        nutritionRes,
        nutritionPrefsRes,
        dashboardProjectsRes,
        dashboardGoalsRes,
        biometricsRes,
        futureStatesRes,
        growthSnapshotsRes,
      ] = await Promise.all([
        fetch('/api/fitness/body-photos'),
        fetch('/api/fitness/goals'),
        fetch('/api/fitness/stats'),
        fetch('/api/fitness/workout-plans'),
        fetch('/api/fitness/nutrition-plans'),
        fetch('/api/fitness/nutrition-preferences'),
        fetch('/api/projects'),
        fetch('/api/goals'),
        fetch('/api/fitness/biometrics'),
        fetch('/api/fitness/future-state'),
        fetch('/api/fitness/strength-growth-snapshots'),
      ])

      // Check for table existence errors
      const responses = [photosRes, goalsRes, statsRes, workoutsRes, nutritionRes]
      const hasTableErrors = responses.some((res) => !res.ok && res.status === 500)

      if (hasTableErrors) {
        setErrorMessage(
          'Fitness database tables not found. Please run the fitness migration in Supabase SQL Editor. See FITNESS_GOALS_FIX.md for instructions.'
        )
        setTimeout(() => setErrorMessage(''), 10000)
      }

      if (photosRes.ok) setBodyPhotos(await photosRes.json())
      if (goalsRes.ok) setFitnessGoals(await goalsRes.json())
      if (statsRes.ok) setFitnessStats(await statsRes.json())
      if (workoutsRes.ok) setWorkoutPlans(await workoutsRes.json())
      if (nutritionRes.ok) setNutritionPlans(await nutritionRes.json())

      let dashboardProjects: Array<Record<string, unknown>> = []
      let dashboardStrategyGoals: Array<Record<string, unknown>> = []
      if (dashboardProjectsRes.ok) {
        const dp = await dashboardProjectsRes.json()
        dashboardProjects = dp.projects || []
      }
      if (dashboardGoalsRes.ok) {
        const dg = await dashboardGoalsRes.json()
        dashboardStrategyGoals = dg.goals || []
      }
      setDashboardGoals(activeDashboardContextFromRows(dashboardProjects, dashboardStrategyGoals))
      if (biometricsRes.ok) {
        const bio = await biometricsRes.json()
        setBiometrics(bio.biometrics || [])
      }
      if (futureStatesRes.ok) {
        const fs = await futureStatesRes.json()
        setFutureStates(Array.isArray(fs) ? fs : [])
      }
      if (growthSnapshotsRes.ok) {
        const gs = await growthSnapshotsRes.json()
        setGrowthSnapshots(Array.isArray(gs) ? gs : [])
      }

      if (nutritionPrefsRes.ok) {
        const prefs = await nutritionPrefsRes.json()
        const pref = prefs?.preferences
        if (pref && !dietPrefsLoaded) {
          if (typeof pref.diet_type === 'string') {
            setSelectedDietType(pref.diet_type)
            setSelectedDietLongDescription(dietLongDescriptions[pref.diet_type] || '')
          }
          if (Array.isArray(pref.diet_modifications)) {
            const predefined = pref.diet_modifications.filter((m: string) =>
              dietModifications.includes(m)
            )
            const custom = pref.diet_modifications.filter(
              (m: string) => !dietModifications.includes(m)
            )
            setSelectedModifications(predefined)
            setCustomModifications(custom.length > 0 ? custom : [''])
          }
          setDietPrefsLoaded(true)
        }
      }
    } catch (error) {
      console.error('Error loading fitness data:', error)
      setErrorMessage('Failed to load fitness data. Please check your connection and try again.')
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const refreshDashboardContext = async () => {
    try {
      const [projectsRes, goalsRes] = await Promise.all([
        fetch('/api/projects'),
        fetch('/api/goals'),
      ])
      let dashboardProjects: Array<Record<string, unknown>> = []
      let dashboardStrategyGoals: Array<Record<string, unknown>> = []
      if (projectsRes.ok) {
        const dp = await projectsRes.json()
        dashboardProjects = dp.projects || []
      }
      if (goalsRes.ok) {
        const dg = await goalsRes.json()
        dashboardStrategyGoals = dg.goals || []
      }
      setDashboardGoals(activeDashboardContextFromRows(dashboardProjects, dashboardStrategyGoals))
    } catch (error) {
      console.error('Error refreshing dashboard context for fitness:', error)
    }
  }

  const refreshBiometrics = async (synced?: FitnessBiometricRow[]) => {
    if (synced?.length) {
      setBiometrics(synced)
    }
    try {
      const res = await fetch(`/api/fitness/biometrics?_=${Date.now()}`, { cache: 'no-store' })
      if (res.ok) {
        const bio = await res.json()
        setBiometrics(bio.biometrics || [])
      }
    } catch (error) {
      console.error('Error refreshing biometrics:', error)
    }
  }

  const saveDietPreferences = async () => {
    setSavingDietPrefs(true)
    try {
      const res = await fetch('/api/fitness/nutrition-preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diet_type: selectedDietType || null,
          diet_modifications: getAllDietModifications(),
        }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        const detail = j?.details ? `: ${j.details}` : ''
        throw new Error(`${j?.error || 'Failed to save diet preferences'}${detail}`)
      }
      setSuccessMessage('Diet preferences saved!')
      setTimeout(() => setSuccessMessage(''), 3000)
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Failed to save diet preferences')
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setSavingDietPrefs(false)
    }
  }

  const handleImageUpload = async (file: File, photoType: 'front' | 'side' | 'back') => {
    setIsLoading(true)
    try {
      const formData = new FormData()
      formData.append('photo', file)
      formData.append('photo_type', photoType)
      formData.append('target_areas', JSON.stringify(selectedTargetAreas))
      formData.append('body_type_goal', selectedBodyType)
      if (heightInches) formData.append('height_inches', heightInches)
      if (weightLbs) formData.append('weight_lbs', weightLbs)

      const response = await fetch('/api/fitness/upload-photo', {
        method: 'POST',
        body: formData,
      })

      if (response.ok) {
        const data = await response.json()
        // The API returns { success, photo, analysis }; older callers expected the row directly.
        const newPhoto = data?.photo ?? data
        setBodyPhotos((prev) => [...prev, newPhoto])
        setShowImageUpload(false)
        setSelectedTargetAreas([])
        setSelectedBodyType('')
        setSuccessMessage('Photo uploaded successfully!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        const j = await response.json().catch(() => ({}))
        const detail = j?.details ? `: ${j.details}` : ''
        setErrorMessage(`${j?.error || 'Failed to upload photo. Please try again.'}${detail}`)
        setTimeout(() => setErrorMessage(''), 6000)
      }
    } catch (error) {
      console.error('Error uploading photo:', error)
      setErrorMessage(
        error instanceof Error
          ? `Failed to upload photo: ${error.message}`
          : 'Failed to upload photo.'
      )
      setTimeout(() => setErrorMessage(''), 6000)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeletePhoto = async (photoId: string) => {
    if (!confirm('Delete this photo? This cannot be undone.')) return
    setIsLoading(true)
    try {
      const response = await fetch(`/api/fitness/upload-photo?id=${encodeURIComponent(photoId)}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        setBodyPhotos((prev) => prev.filter((p) => p.id !== photoId))
        setSuccessMessage('Photo deleted.')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        const j = await response.json().catch(() => ({}))
        setErrorMessage(`Failed to delete photo: ${j.details || j.error || 'Unknown error'}`)
        setTimeout(() => setErrorMessage(''), 6000)
      }
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const generateFutureState = async () => {
    if (bodyPhotos.length === 0) {
      setErrorMessage('Upload at least one body photo first.')
      setTimeout(() => setErrorMessage(''), 5000)
      return
    }
    setGeneratingFuture(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const response = await fetch('/api/fitness/future-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeframe_months: futureTimeframe }),
      })
      const json = await response.json().catch(() => ({}))
      if (response.ok && json.future_state) {
        let fs = json.future_state as FutureState

        if (!isFutureStatePersisted(fs)) {
          const persisted = await persistFutureStateToGallery(fs, { silent: true })
          if (persisted) {
            fs = persisted
          } else if (json.warning) {
            setErrorMessage(json.warning)
            setTimeout(() => setErrorMessage(''), 10000)
          }
        }

        setFutureStates((prev) => [fs, ...prev.filter((item) => item.id !== fs.id)])

        if (isFutureStatePersisted(fs)) {
          setSuccessMessage(`Your ${futureTimeframe}-month future state is saved in your gallery.`)
          setTimeout(() => setSuccessMessage(''), 5000)
        } else {
          setSuccessMessage('Future state generated. Click Save to Gallery to keep it permanently.')
          setTimeout(() => setSuccessMessage(''), 8000)
        }
      } else {
        setErrorMessage(
          `Failed to generate future state: ${json.details || json.error || 'Unknown error'}`
        )
        setTimeout(() => setErrorMessage(''), 8000)
      }
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setGeneratingFuture(false)
    }
  }

  const persistFutureStateToGallery = async (
    fs: FutureState,
    options?: { silent?: boolean }
  ): Promise<FutureState | null> => {
    if (isFutureStatePersisted(fs)) return fs

    try {
      const persistRes = await fetch('/api/fitness/future-state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: fs.id,
          image_url: fs.image_url,
          timeframe_months: fs.timeframe_months,
          source_photo_ids: fs.source_photo_ids || [],
          prompt: fs.prompt,
        }),
      })
      const persistJson = await persistRes.json().catch(() => ({}))
      if (!persistRes.ok || !persistJson.future_state) {
        if (!options?.silent) {
          setErrorMessage(
            `Could not save to gallery: ${persistJson.details || persistJson.error || 'Unknown error'}`
          )
          setTimeout(() => setErrorMessage(''), 8000)
        }
        return null
      }

      const saved = persistJson.future_state as FutureState
      setFutureStates((prev) => prev.map((item) => (item.id === fs.id ? saved : item)))
      if (!options?.silent) {
        setSuccessMessage('Future state saved to your gallery.')
        setTimeout(() => setSuccessMessage(''), 5000)
      }
      return saved
    } catch (error) {
      if (!options?.silent) {
        setErrorMessage(
          `Network error: ${error instanceof Error ? error.message : 'Unknown error'}`
        )
        setTimeout(() => setErrorMessage(''), 5000)
      }
      return null
    }
  }

  const downloadFutureStateImage = async (fs: FutureState) => {
    setSavingFutureStateId(fs.id)
    setErrorMessage('')

    try {
      let saved = fs
      if (!isFutureStatePersisted(fs)) {
        const persisted = await persistFutureStateToGallery(fs, { silent: true })
        if (persisted) saved = persisted
      }

      if (isFutureStatePersisted(saved)) {
        const downloadRes = await fetch(
          `/api/fitness/future-state?download=${encodeURIComponent(saved.id)}`
        )
        if (downloadRes.ok) {
          const blob = await downloadRes.blob()
          triggerFutureStateDownload(blob, saved)
          setSuccessMessage('Download started.')
          setTimeout(() => setSuccessMessage(''), 3000)
          return
        }
      }

      const imageRes = await fetch(saved.image_url, { cache: 'no-store' })
      if (!imageRes.ok) throw new Error('Could not fetch image')
      const blob = await imageRes.blob()
      triggerFutureStateDownload(blob, saved)
      setSuccessMessage('Download started.')
      setTimeout(() => setSuccessMessage(''), 3000)
    } catch {
      window.open(fs.image_url, '_blank', 'noopener,noreferrer')
      setSuccessMessage('Opened image in a new tab — use your browser to save it.')
      setTimeout(() => setSuccessMessage(''), 5000)
    } finally {
      setSavingFutureStateId(null)
    }
  }

  const triggerFutureStateDownload = (blob: Blob, fs: FutureState) => {
    const ext = fs.image_url.toLowerCase().includes('.png') ? 'png' : 'jpg'
    const filename = `lifestacks-future-${fs.timeframe_months}mo-${new Date(fs.created_at).toISOString().slice(0, 10)}.${ext}`
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(objectUrl)
  }

  const handleSaveFutureStateToGallery = async (fs: FutureState) => {
    setSavingFutureStateId(fs.id)
    await persistFutureStateToGallery(fs)
    setSavingFutureStateId(null)
  }

  const resolveStrengthGrowthChart = async (strengthStats: FitnessStat[], force = false) => {
    setLoadingGrowthChart(true)
    setErrorMessage('')
    try {
      const response = await fetch('/api/fitness/strength-growth-snapshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stats: strengthStats, force }),
      })
      const json = await response.json().catch(() => ({}))
      if (!response.ok || !json.snapshot) {
        setErrorMessage(
          json.details || json.error || 'Could not load strength growth chart history.'
        )
        setTimeout(() => setErrorMessage(''), 8000)
        return null
      }

      const snapshot = json.snapshot as StrengthGrowthSnapshot
      setActiveGrowthSnapshot(snapshot)
      setGrowthChartCached(json.cached === true)
      setGrowthSnapshots((prev) => {
        const without = prev.filter((item) => item.id !== snapshot.id)
        return [snapshot, ...without]
      })
      return snapshot
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
      return null
    } finally {
      setLoadingGrowthChart(false)
    }
  }

  const handleTrackGrowthToggle = async (strengthStats: FitnessStat[]) => {
    if (showStrengthGrowth) {
      setShowStrengthGrowth(false)
      return
    }

    if (strengthStats.length === 0) {
      setErrorMessage('Log at least one strength stat before tracking growth.')
      setTimeout(() => setErrorMessage(''), 5000)
      return
    }

    setShowStrengthGrowth(true)
    await resolveStrengthGrowthChart(strengthStats)
  }

  const handleDeleteGrowthSnapshot = async (snapshotId: string) => {
    if (!confirm('Delete this saved growth chart?')) return

    try {
      const response = await fetch(
        `/api/fitness/strength-growth-snapshots?id=${encodeURIComponent(snapshotId)}`,
        { method: 'DELETE' }
      )
      if (!response.ok) {
        const json = await response.json().catch(() => ({}))
        setErrorMessage(json.error || 'Failed to delete saved chart.')
        setTimeout(() => setErrorMessage(''), 5000)
        return
      }

      setGrowthSnapshots((prev) => prev.filter((item) => item.id !== snapshotId))
      if (activeGrowthSnapshot?.id === snapshotId) {
        setActiveGrowthSnapshot(null)
        setGrowthChartCached(false)
      }
      setSuccessMessage('Saved growth chart deleted.')
      setTimeout(() => setSuccessMessage(''), 3000)
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    }
  }

  const handleDeleteFutureState = async (id: string) => {
    if (!confirm('Delete this future-state image?')) return
    if (id.startsWith('temp-')) {
      setFutureStates((prev) => prev.filter((f) => f.id !== id))
      return
    }
    try {
      const response = await fetch(`/api/fitness/future-state?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        setFutureStates((prev) => prev.filter((f) => f.id !== id))
      } else {
        const j = await response.json().catch(() => ({}))
        setErrorMessage(`Failed to delete: ${j.details || j.error || 'Unknown error'}`)
        setTimeout(() => setErrorMessage(''), 6000)
      }
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    }
  }

  const handleUpdateNutritionPlan = async (planData: Partial<NutritionPlan> & { id: string }) => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/fitness/nutrition-plans', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planData),
      })
      if (response.ok) {
        const updated = await response.json()
        setNutritionPlans((prev) =>
          prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p))
        )
        setEditingNutritionPlan(null)
        setSuccessMessage('Nutrition plan updated!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        const j = await response.json().catch(() => ({}))
        setErrorMessage(`Failed to update plan: ${j.details || j.error || 'Unknown error'}`)
        setTimeout(() => setErrorMessage(''), 6000)
      }
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoalSubmit = async (goalData: any) => {
    setIsLoading(true)
    const isEdit = !!editingGoal
    try {
      const response = await fetch('/api/fitness/goals', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: editingGoal!.id, ...goalData } : goalData),
      })

      if (response.ok) {
        const savedGoal = await response.json()
        setFitnessGoals((prev) =>
          isEdit ? prev.map((g) => (g.id === savedGoal.id ? savedGoal : g)) : [...prev, savedGoal]
        )
        setShowGoalForm(false)
        setEditingGoal(null)
        setSuccessMessage(isEdit ? 'Fitness goal updated!' : 'Fitness goal created successfully!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        const errorData = await response.json()
        console.error('Goal save error:', errorData)
        setErrorMessage(
          `Failed to ${isEdit ? 'update' : 'create'} goal: ${errorData.details || errorData.error || 'Unknown error'}`
        )
        setTimeout(() => setErrorMessage(''), 8000)
      }
    } catch (error) {
      console.error('Error saving goal:', error)
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const openEditGoal = (goal: FitnessGoal) => {
    setEditingGoal(goal)
    setShowGoalForm(true)
  }

  const closeGoalForm = () => {
    setShowGoalForm(false)
    setEditingGoal(null)
  }

  // Patch a goal via the API and reflect the change locally.
  const patchGoal = async (id: string, updates: Record<string, unknown>, successMsg: string) => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/fitness/goals', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates }),
      })
      if (response.ok) {
        const updated = await response.json()
        setFitnessGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...updated } : g)))
        setSuccessMessage(successMsg)
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        const err = await response.json().catch(() => ({}))
        setErrorMessage(`Failed to update goal: ${err.details || err.error || 'Unknown error'}`)
        setTimeout(() => setErrorMessage(''), 6000)
      }
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCompleteGoal = (goal: FitnessGoal) =>
    patchGoal(
      goal.id,
      { completed_at: new Date().toISOString(), is_active: false },
      'Goal marked complete! 🎉'
    )

  const handleReopenGoal = (goal: FitnessGoal) =>
    patchGoal(goal.id, { completed_at: null, is_active: true }, 'Goal moved back to active.')

  const handleDeleteGoal = async (goal: FitnessGoal) => {
    if (!confirm('Delete this fitness goal? This cannot be undone.')) return
    setIsLoading(true)
    try {
      const response = await fetch(`/api/fitness/goals?id=${encodeURIComponent(goal.id)}`, {
        method: 'DELETE',
      })
      if (response.ok) {
        setFitnessGoals((prev) => prev.filter((g) => g.id !== goal.id))
        setSuccessMessage('Goal deleted.')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        const err = await response.json().catch(() => ({}))
        setErrorMessage(`Failed to delete goal: ${err.details || err.error || 'Unknown error'}`)
        setTimeout(() => setErrorMessage(''), 6000)
      }
    } catch (error) {
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const handleStatsSubmit = async (statsData: any) => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/fitness/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(statsData),
      })

      if (response.ok) {
        const newStats = await response.json()
        setFitnessStats((prev) => [...prev, ...newStats])
        setShowStatsForm(false)
        setSuccessMessage('Fitness stats logged successfully!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        setErrorMessage('Failed to log stats. Please try again.')
        setTimeout(() => setErrorMessage(''), 5000)
      }
    } catch (error) {
      console.error('Error saving stats:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleEditStat = (stat: FitnessStat) => {
    setEditingStat(stat)
    setShowEditStatForm(true)
  }

  const handleUpdateStat = async (updatedStat: any) => {
    setIsLoading(true)
    try {
      // Log a NEW dated entry instead of overwriting the old one, so the
      // previous value stays in the log and we can chart growth over time.
      const { id: _id, ...fields } = updatedStat
      const response = await fetch('/api/fitness/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stats: [fields] }),
      })

      if (response.ok) {
        const created = await response.json()
        const newStats = Array.isArray(created) ? created : []
        setFitnessStats((prev) => [...newStats, ...prev])
        setShowEditStatForm(false)
        setEditingStat(null)
        setSuccessMessage('New measurement logged. Previous entries are kept to track growth.')
        setTimeout(() => setSuccessMessage(''), 3500)
      } else {
        setErrorMessage('Failed to log update. Please try again.')
        setTimeout(() => setErrorMessage(''), 5000)
      }
    } catch (error) {
      console.error('Error logging stat update:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteStat = async (statId: string) => {
    if (!confirm('Are you sure you want to delete this stat?')) {
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch(`/api/fitness/stats?id=${statId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        setFitnessStats((prev) => prev.filter((stat) => stat.id !== statId))
        setSuccessMessage('Stat deleted successfully!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        setErrorMessage('Failed to delete stat. Please try again.')
        setTimeout(() => setErrorMessage(''), 5000)
      }
    } catch (error) {
      console.error('Error deleting stat:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const generateWorkoutPlan = async () => {
    setGeneratingWorkoutPlan(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const response = await fetch('/api/fitness/generate-workout-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goals: fitnessGoals.filter((g) => !g.completed_at && g.is_active !== false),
          stats: fitnessStats,
          target_areas: selectedTargetAreas,
          body_type_goal: selectedBodyType,
          dashboard_goals: dashboardGoals,
          latest_biometrics: biometrics[0] ?? null,
          body_photos: bodyPhotos,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        if (result.workout_plan) {
          setWorkoutPlans((prev) => [...prev, result.workout_plan])
          setModalWorkoutPlan(result.workout_plan)
          setWorkoutModalOpen(true)
          setActiveTab('workouts')
          setSuccessMessage('Workout plan generated successfully!')
          setTimeout(() => setSuccessMessage(''), 5000)
        } else {
          setErrorMessage('Failed to generate workout plan. Please try again.')
          setTimeout(() => setErrorMessage(''), 5000)
        }
      } else {
        const errorData = await response.json()
        console.error('Workout plan generation error:', errorData)
        setErrorMessage(
          `Failed to generate workout plan: ${errorData.details || errorData.error || 'Unknown error'}`
        )
        setTimeout(() => setErrorMessage(''), 8000)
      }
    } catch (error) {
      console.error('Error generating workout plan:', error)
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setGeneratingWorkoutPlan(false)
    }
  }

  const generateShoppingList = async () => {
    const normalizedZip = zipcode.replace(/\D/g, '').slice(0, 5)
    if (!/^\d{5}$/.test(normalizedZip)) {
      setErrorMessage('Enter a valid 5-digit zipcode to generate a shopping list.')
      setTimeout(() => setErrorMessage(''), 5000)
      return
    }

    setGeneratingShoppingList(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const response = await fetch('/api/fitness/generate-shopping-list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          zipcode: normalizedZip,
          nutrition_plan_id: selectedShoppingPlanId || undefined,
        }),
      })

      const result = await response.json()
      if (!response.ok) {
        throw new Error(
          `${result.error || 'Failed to generate shopping list'}${result.details ? `: ${result.details}` : ''}`
        )
      }

      setGeneratedShoppingList(result.shopping_list)
      try {
        localStorage.setItem('fitness_tracker_zipcode', normalizedZip)
      } catch {
        /* ignore */
      }

      if (result.nutrition_plan) {
        setNutritionPlans((prev) =>
          prev.map((p) =>
            p.id === result.nutrition_plan.id ? { ...p, ...result.nutrition_plan } : p
          )
        )
      }

      setSuccessMessage('Shopping list generated!')
      setTimeout(() => setSuccessMessage(''), 5000)
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Failed to generate shopping list')
      setTimeout(() => setErrorMessage(''), 8000)
    } finally {
      setGeneratingShoppingList(false)
    }
  }

  const generateNutritionPlan = async () => {
    setIsLoading(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const response = await fetch('/api/fitness/generate-nutrition-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goals: fitnessGoals,
          stats: fitnessStats,
          body_photos: bodyPhotos,
          diet_type: selectedDietType,
          diet_modifications: getAllDietModifications(),
          zipcode: zipcode,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        if (result.nutrition_plan) {
          setNutritionPlans((prev) => [...prev, result.nutrition_plan])
          setSuccessMessage('Nutrition plan generated successfully!')
          setTimeout(() => setSuccessMessage(''), 5000)
        } else {
          setErrorMessage('Failed to generate nutrition plan. Please try again.')
          setTimeout(() => setErrorMessage(''), 5000)
        }
      } else {
        const errorData = await response.json()
        console.error('Nutrition plan generation error:', errorData)
        setErrorMessage(
          `Failed to generate nutrition plan: ${errorData.details || errorData.error || 'Unknown error'}`
        )
        setTimeout(() => setErrorMessage(''), 8000)
      }
    } catch (error) {
      console.error('Error generating nutrition plan:', error)
      setErrorMessage(`Network error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const deleteWorkoutPlan = async (planId: string) => {
    if (!confirm('Are you sure you want to delete this workout plan?')) {
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch(`/api/fitness/workout-plans?id=${planId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        setWorkoutPlans((prev) => prev.filter((plan) => plan.id !== planId))
        if (modalWorkoutPlan?.id === planId) {
          setModalWorkoutPlan(null)
          setWorkoutModalOpen(false)
        }
        setSuccessMessage('Workout plan deleted successfully!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        setErrorMessage('Failed to delete workout plan. Please try again.')
        setTimeout(() => setErrorMessage(''), 5000)
      }
    } catch (error) {
      console.error('Error deleting workout plan:', error)
      setErrorMessage('Failed to delete workout plan. Please try again.')
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const deleteNutritionPlan = async (planId: string) => {
    if (!confirm('Are you sure you want to delete this nutrition plan?')) {
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch(`/api/fitness/nutrition-plans?id=${planId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        setNutritionPlans((prev) => prev.filter((plan) => plan.id !== planId))
        if (editingNutritionPlan?.id === planId) {
          setEditingNutritionPlan(null)
        }
        setSuccessMessage('Nutrition plan deleted successfully!')
        setTimeout(() => setSuccessMessage(''), 3000)
      } else {
        setErrorMessage('Failed to delete nutrition plan. Please try again.')
        setTimeout(() => setErrorMessage(''), 5000)
      }
    } catch (error) {
      console.error('Error deleting nutrition plan:', error)
      setErrorMessage('Failed to delete nutrition plan. Please try again.')
      setTimeout(() => setErrorMessage(''), 5000)
    } finally {
      setIsLoading(false)
    }
  }

  const handleExerciseClick = (exerciseName: string) => {
    setSelectedExercise(exerciseName)
    setShowExerciseModal(true)
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'goals', label: 'Goals', icon: Target },
    { id: 'body-analysis', label: 'Body Analysis', icon: Camera },
    { id: 'stats', label: 'Current Stats', icon: Activity },
    { id: 'workouts', label: 'Workouts', icon: Dumbbell },
    { id: 'nutrition', label: 'Nutrition', icon: Utensils },
    { id: 'progress', label: 'Progress', icon: TrendingUp },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Link href="/modules">
                <button className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 hover:text-accent-foreground h-9 rounded-md px-3 hover:bg-gray-100">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Stacks
                </button>
              </Link>
              <div>
                <h1 className="text-3xl font-bold text-black flex items-center">
                  <Activity className="h-8 w-8 mr-3 text-green-600" />
                  Fitness Tracker
                </h1>
                <p className="text-sm text-gray-600">Track your fitness journey</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        {/* Tab Navigation */}
        <div className="bg-white rounded-lg border border-gray-200 mb-6">
          <div className="flex overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center space-x-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === tab.id
                      ? 'border-green-600 text-green-600 bg-green-50'
                      : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Success/Error Messages */}
        {successMessage && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded-lg flex items-center">
            <CheckCircle className="h-5 w-5 mr-2" />
            {successMessage}
          </div>
        )}
        {errorMessage && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg flex items-center">
            <AlertCircle className="h-5 w-5 mr-2" />
            {errorMessage}
          </div>
        )}

        {/* Tab Content */}
        <div className="space-y-6">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Quick Stats */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold mb-4 flex items-center">
                  <BarChart3 className="h-5 w-5 mr-2 text-green-600" />
                  Quick Stats
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Active Goals</span>
                    <span className="font-semibold">
                      {fitnessGoals.filter((g) => g.is_active).length}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Body Photos</span>
                    <span className="font-semibold">{bodyPhotos.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Workout Plans</span>
                    <span className="font-semibold">{workoutPlans.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Nutrition Plans</span>
                    <span className="font-semibold">{nutritionPlans.length}</span>
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold mb-4 flex items-center">
                  <Clock className="h-5 w-5 mr-2 text-blue-600" />
                  Recent Activity
                </h3>
                <div className="space-y-3">
                  {fitnessStats.slice(0, 3).map((stat) => (
                    <div key={stat.id} className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">{stat.exercise_name}</span>
                      <span className="text-sm font-medium">
                        {stat.measurement_value} {stat.measurement_unit}
                      </span>
                    </div>
                  ))}
                  {fitnessStats.length === 0 && (
                    <p className="text-sm text-gray-500">No recent activity</p>
                  )}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold mb-4 flex items-center">
                  <Zap className="h-5 w-5 mr-2 text-purple-600" />
                  Quick Actions
                </h3>
                <div className="space-y-2">
                  <button
                    onClick={() => setShowImageUpload(true)}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded flex items-center"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Upload Body Photo
                  </button>
                  <button
                    onClick={() => {
                      setEditingGoal(null)
                      setShowGoalForm(true)
                    }}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded flex items-center"
                  >
                    <Target className="h-4 w-4 mr-2" />
                    Set Fitness Goal
                  </button>
                  <button
                    onClick={() => setShowStatsForm(true)}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded flex items-center"
                  >
                    <Activity className="h-4 w-4 mr-2" />
                    Log Current Stats
                  </button>
                  <button
                    onClick={generateWorkoutPlan}
                    disabled={isLoading || generatingWorkoutPlan}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded flex items-center disabled:opacity-50"
                  >
                    {generatingWorkoutPlan ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Dumbbell className="h-4 w-4 mr-2" />
                    )}
                    Generate Workout Plan
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'body-analysis' && (
            <div className="space-y-6">
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center">
                    <Camera className="h-5 w-5 mr-2 text-green-600" />
                    Body Analysis
                  </h3>
                  {/* Only show the header upload button when photos exist; the empty
                      state already has its own "Upload Your First Photo" button. */}
                  {bodyPhotos.length > 0 && (
                    <button
                      onClick={() => setShowImageUpload(true)}
                      className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Upload Photo
                    </button>
                  )}
                </div>

                {bodyPhotos.length === 0 ? (
                  <div className="text-center py-12">
                    <Camera className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No body photos uploaded
                    </h4>
                    <p className="text-gray-600 mb-4">
                      Upload photos to get AI-powered body analysis and personalized recommendations
                    </p>
                    <button
                      onClick={() => setShowImageUpload(true)}
                      className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Upload Your First Photo
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {bodyPhotos.map((photo) => (
                      <div key={photo.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="relative aspect-square bg-gray-100 rounded-lg mb-4 overflow-hidden">
                          {photo.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={photo.photo_url}
                              alt={`${photo.photo_type} body photo`}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <ImageIcon className="h-12 w-12 text-gray-400" />
                            </div>
                          )}
                          <button
                            onClick={() => handleDeletePhoto(photo.id)}
                            title="Delete photo"
                            className="absolute top-2 right-2 inline-flex items-center justify-center rounded-full bg-white/90 p-1.5 text-red-600 shadow hover:bg-white hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium capitalize">
                              {photo.photo_type}
                            </span>
                            {photo.is_primary && (
                              <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">
                                Primary
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-600">
                            {new Date(photo.uploaded_at).toLocaleDateString()}
                          </div>
                          {photo.target_areas.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {photo.target_areas.map((area) => (
                                <span
                                  key={area}
                                  className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded"
                                >
                                  {area}
                                </span>
                              ))}
                            </div>
                          )}

                          {photo.analysis_data?.analysis_text ? (
                            <div className="pt-2">
                              <button
                                onClick={() =>
                                  setExpandedPhotoId(expandedPhotoId === photo.id ? null : photo.id)
                                }
                                className="inline-flex items-center text-xs font-medium text-green-700 hover:text-green-800"
                              >
                                <Zap className="h-3.5 w-3.5 mr-1" />
                                {expandedPhotoId === photo.id
                                  ? 'Hide AI analysis'
                                  : 'View AI analysis'}
                              </button>
                              {expandedPhotoId === photo.id && (
                                <div className="mt-2 rounded-lg bg-green-50 border border-green-100 p-3 text-xs text-gray-700 whitespace-pre-wrap max-h-72 overflow-y-auto">
                                  {photo.analysis_data.analysis_text}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="pt-1 text-xs text-gray-400 italic">
                              AI analysis unavailable for this photo.
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Future State */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                  <h3 className="text-lg font-semibold flex items-center">
                    <Sparkles className="h-5 w-5 mr-2 text-purple-600" />
                    Future State
                  </h3>
                  <div className="flex items-center gap-2">
                    <select
                      value={futureTimeframe}
                      onChange={(e) => setFutureTimeframe(parseInt(e.target.value, 10))}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value={3}>3 months</option>
                      <option value={6}>6 months</option>
                      <option value={9}>9 months</option>
                      <option value={12}>12 months</option>
                    </select>
                    <button
                      onClick={generateFutureState}
                      disabled={generatingFuture || bodyPhotos.length === 0}
                      className="inline-flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                    >
                      {generatingFuture ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-2" />
                      )}
                      {generatingFuture ? 'Generating…' : 'Generate Future State'}
                    </button>
                  </div>
                </div>
                <p className="text-sm text-gray-600 mb-4">
                  Uses your most recent photos plus your prescribed workout and nutrition plans to
                  project a realistic, improved physique if you stay consistent. Motivational
                  visualization — not a guarantee. Saved images stay in your gallery below with a
                  timestamp so you can revisit them anytime.
                </p>

                {futureStates.some((fs) => isFutureStatePersisted(fs)) && (
                  <div className="mb-4 rounded-lg border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-900">
                    {futureStates.filter((fs) => isFutureStatePersisted(fs)).length} saved future
                    state
                    {futureStates.filter((fs) => isFutureStatePersisted(fs)).length === 1
                      ? ''
                      : 's'}{' '}
                    in your gallery.
                  </div>
                )}

                {generatingFuture && (
                  <div className="mb-4 rounded-lg border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-800">
                    Generating your {futureTimeframe}-month projection — this can take up to a
                    minute.
                  </div>
                )}

                {bodyPhotos.length === 0 ? (
                  <div className="text-center py-8 text-sm text-gray-500">
                    Upload a body photo above to unlock your Future State projection.
                  </div>
                ) : futureStates.length === 0 ? (
                  <div className="text-center py-8 text-sm text-gray-500">
                    No future-state images yet. Pick a timeframe and generate one.
                  </div>
                ) : (
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                      <Clock className="h-4 w-4 mr-2 text-gray-500" />
                      Saved Future States
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {futureStates.map((fs) => (
                        <div key={fs.id} className="border border-gray-200 rounded-lg p-4">
                          <div className="relative aspect-[2/3] bg-gray-100 rounded-lg mb-3 overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={fs.image_url}
                              alt={`Projected physique in ${fs.timeframe_months} months`}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                            <span className="absolute top-2 left-2 rounded-full bg-purple-600/90 px-2 py-0.5 text-xs font-medium text-white">
                              +{fs.timeframe_months} months
                            </span>
                            {isFutureStatePersisted(fs) ? (
                              <span className="absolute bottom-2 left-2 rounded-full bg-green-600/95 px-2 py-0.5 text-xs font-medium text-white">
                                Saved
                              </span>
                            ) : (
                              <span className="absolute bottom-2 left-2 rounded-full bg-amber-500/95 px-2 py-0.5 text-xs font-medium text-white">
                                Not saved yet
                              </span>
                            )}
                            <button
                              onClick={() => handleDeleteFutureState(fs.id)}
                              title="Delete image"
                              className="absolute top-2 right-2 inline-flex items-center justify-center rounded-full bg-white/90 p-1.5 text-red-600 shadow hover:bg-white hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="space-y-2">
                            <div className="text-xs text-gray-500 flex items-center min-w-0">
                              <Clock className="h-3 w-3 mr-1 shrink-0" />
                              <span className="truncate">
                                {new Date(fs.created_at).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {!isFutureStatePersisted(fs) && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveFutureStateToGallery(fs)}
                                  disabled={savingFutureStateId === fs.id}
                                  title="Save to your gallery"
                                  className="inline-flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 text-xs font-medium text-green-800 hover:bg-green-100 disabled:opacity-60"
                                >
                                  {savingFutureStateId === fs.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Save className="h-3.5 w-3.5" />
                                  )}
                                  Save to Gallery
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => downloadFutureStateImage(fs)}
                                disabled={savingFutureStateId === fs.id}
                                title="Download image file"
                                className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-medium text-purple-800 hover:bg-purple-100 disabled:opacity-60"
                              >
                                {savingFutureStateId === fs.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                                Download
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Goals Tab */}
          {activeTab === 'goals' &&
            (() => {
              const activeGoals = fitnessGoals.filter((g) => !g.completed_at)
              const completedGoals = fitnessGoals.filter((g) => !!g.completed_at)

              const priorityBadge = (level: string) =>
                level === 'high'
                  ? 'bg-red-100 text-red-800'
                  : level === 'medium'
                    ? 'bg-yellow-100 text-yellow-800'
                    : 'bg-green-100 text-green-800'

              const renderGoalCard = (goal: FitnessGoal) => {
                const completed = !!goal.completed_at
                return (
                  <div
                    key={goal.id}
                    className={`rounded-lg p-4 border ${
                      completed ? 'border-green-200 bg-green-50/40' : 'border-gray-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-medium text-gray-900 capitalize flex items-center">
                        {completed && <CheckCircle className="h-4 w-4 mr-2 text-green-600" />}
                        {goal.goal_type.replace(/_/g, ' ')}
                      </h4>
                      <span
                        className={`text-xs px-2 py-1 rounded ${
                          completed
                            ? 'bg-green-100 text-green-800'
                            : priorityBadge(goal.priority_level)
                        }`}
                      >
                        {completed ? 'Completed' : goal.priority_level}
                      </span>
                    </div>
                    {goal.target_weight && (
                      <p className="text-sm text-gray-600 mb-2">
                        Target Weight: {goal.target_weight} lbs
                      </p>
                    )}
                    {goal.target_areas.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {goal.target_areas.map((area) => (
                          <span
                            key={area}
                            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded"
                          >
                            {area}
                          </span>
                        ))}
                      </div>
                    )}
                    {goal.description && (
                      <p className="text-sm text-gray-600 mb-2 italic">"{goal.description}"</p>
                    )}
                    {completed ? (
                      <p className="text-xs text-green-700 mb-3">
                        Completed on {new Date(goal.completed_at as string).toLocaleDateString()}
                      </p>
                    ) : (
                      <p className="text-sm text-gray-500 mb-3">
                        Timeline: {goal.timeline_weeks} weeks
                      </p>
                    )}

                    <div
                      className={`flex flex-wrap gap-2 pt-2 border-t ${
                        completed ? 'border-green-100' : 'border-gray-100'
                      }`}
                    >
                      {completed ? (
                        <button
                          onClick={() => handleReopenGoal(goal)}
                          disabled={isLoading}
                          className="inline-flex items-center px-3 py-1.5 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <RotateCcw className="h-4 w-4 mr-1.5" />
                          Reopen
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => openEditGoal(goal)}
                            disabled={isLoading}
                            className="inline-flex items-center px-3 py-1.5 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            <Edit className="h-4 w-4 mr-1.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => handleCompleteGoal(goal)}
                            disabled={isLoading}
                            className="inline-flex items-center px-3 py-1.5 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                          >
                            <CheckCircle className="h-4 w-4 mr-1.5" />
                            Complete
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDeleteGoal(goal)}
                        disabled={isLoading}
                        className="inline-flex items-center px-3 py-1.5 text-sm rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        title="Delete goal"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )
              }

              return (
                <div className="space-y-6">
                  <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold flex items-center">
                        <Target className="h-5 w-5 mr-2 text-green-600" />
                        Fitness Goals
                      </h3>
                      <button
                        onClick={() => {
                          setEditingGoal(null)
                          setShowGoalForm(true)
                        }}
                        className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Goal
                      </button>
                    </div>

                    {/* Active / Completed sub-tabs */}
                    <div className="flex gap-1 mb-6 border-b border-gray-200">
                      <button
                        onClick={() => setGoalsView('active')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                          goalsView === 'active'
                            ? 'border-green-600 text-green-700'
                            : 'border-transparent text-gray-500 hover:text-gray-700'
                        }`}
                      >
                        Active ({activeGoals.length})
                      </button>
                      <button
                        onClick={() => setGoalsView('completed')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                          goalsView === 'completed'
                            ? 'border-green-600 text-green-700'
                            : 'border-transparent text-gray-500 hover:text-gray-700'
                        }`}
                      >
                        Completed ({completedGoals.length})
                      </button>
                    </div>

                    {goalsView === 'active' ? (
                      activeGoals.length === 0 ? (
                        <div className="text-center py-12">
                          <Target className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                          <h4 className="text-lg font-medium text-gray-900 mb-2">
                            No active fitness goals
                          </h4>
                          <p className="text-gray-600 mb-4">
                            Set a fitness goal to start tracking your progress
                          </p>
                          <button
                            onClick={() => {
                              setEditingGoal(null)
                              setShowGoalForm(true)
                            }}
                            className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                          >
                            <Target className="h-4 w-4 mr-2" />
                            Set Your First Goal
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {activeGoals.map(renderGoalCard)}
                        </div>
                      )
                    ) : completedGoals.length === 0 ? (
                      <div className="text-center py-12">
                        <CheckCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <h4 className="text-lg font-medium text-gray-900 mb-2">
                          No completed goals yet
                        </h4>
                        <p className="text-gray-600">
                          When you complete an active goal, it will be saved here.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {completedGoals.map(renderGoalCard)}
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}

          {/* Stats Tab */}
          {activeTab === 'stats' && (
            <div className="space-y-6">
              <BiometricsSection
                latestFitbitOptIn={!!biometrics[0]?.fitbit_opt_in}
                onAfterSave={(synced) => refreshBiometrics(synced)}
              />

              <BiometricsOverview
                biometrics={biometrics}
                onBiometricDeleted={(id) =>
                  setBiometrics((prev) => prev.filter((row) => row.id !== id))
                }
              />

              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center">
                    <Activity className="h-5 w-5 mr-2 text-green-600" />
                    Current Fitness Stats
                  </h3>
                  <button
                    onClick={() => setShowStatsForm(true)}
                    className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Log Stats
                  </button>
                </div>

                {fitnessStats.length === 0 ? (
                  <div className="text-center py-12">
                    <Activity className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No fitness stats logged
                    </h4>
                    <p className="text-gray-600 mb-4">
                      Log your current fitness statistics to track your progress
                    </p>
                    <button
                      onClick={() => setShowStatsForm(true)}
                      className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      <Activity className="h-4 w-4 mr-2" />
                      Log Your First Stats
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {statTypes.map((statType) => {
                      const typeStats = fitnessStats.filter((s) => s.stat_type === statType.type)
                      if (typeStats.length === 0) return null

                      return (
                        <div key={statType.type} className="border border-gray-200 rounded-lg p-4">
                          <h4 className="font-medium text-gray-900 mb-3 capitalize">
                            {statType.type} Stats
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {typeStats.map((stat) => (
                              <div
                                key={stat.id}
                                className="flex flex-wrap justify-between items-center gap-2 p-3 bg-gray-50 rounded"
                              >
                                <div className="flex-1 min-w-[120px]">
                                  <p className="font-medium text-sm">{stat.exercise_name}</p>
                                  {stat.rep_range && (
                                    <p className="text-xs text-gray-500">{stat.rep_range} reps</p>
                                  )}
                                </div>
                                <div className="text-right mr-2">
                                  <p className="font-semibold">
                                    {stat.measurement_value} {stat.measurement_unit}
                                  </p>
                                  <p className="text-xs text-gray-500">
                                    {new Date(stat.recorded_at).toLocaleString()}
                                  </p>
                                </div>
                                <div className="flex space-x-1">
                                  <button
                                    onClick={() => handleEditStat(stat)}
                                    className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                                    title="Log an updated measurement (keeps history)"
                                  >
                                    <Edit className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteStat(stat.id)}
                                    className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded"
                                    title="Delete stat"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>

                          {statType.type === 'strength' && (
                            <div className="mt-4 border-t border-gray-200 pt-4">
                              <button
                                onClick={() => handleTrackGrowthToggle(typeStats)}
                                disabled={loadingGrowthChart}
                                className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60"
                              >
                                {loadingGrowthChart ? (
                                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                ) : (
                                  <TrendingUp className="h-4 w-4 mr-2" />
                                )}
                                {showStrengthGrowth ? 'Hide Growth' : 'Track Growth'}
                              </button>

                              {showStrengthGrowth && (
                                <div className="mt-4 space-y-4">
                                  {growthChartCached && activeGrowthSnapshot && (
                                    <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                                      Showing saved chart from{' '}
                                      {new Date(activeGrowthSnapshot.created_at).toLocaleString()}.
                                      No new strength entries since this snapshot.
                                    </div>
                                  )}
                                  {activeGrowthSnapshot &&
                                    computeStrengthStatsFingerprint(typeStats) !==
                                      activeGrowthSnapshot.stats_fingerprint && (
                                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
                                        <span>
                                          Viewing a saved chart from{' '}
                                          {new Date(
                                            activeGrowthSnapshot.created_at
                                          ).toLocaleString()}
                                          . Your current stats may differ.
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            resolveStrengthGrowthChart(typeStats, true)
                                          }
                                          disabled={loadingGrowthChart}
                                          className="inline-flex items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                                        >
                                          Save current chart
                                        </button>
                                      </div>
                                    )}
                                  <p className="text-sm text-gray-600">
                                    Each strength exercise is plotted as % change from its first
                                    logged value, so reps and weight can be compared on one chart.
                                  </p>
                                  <StrengthGrowthChart
                                    stats={
                                      activeGrowthSnapshot?.chart_data?.length
                                        ? activeGrowthSnapshot.chart_data
                                        : typeStats
                                    }
                                  />

                                  {growthSnapshots.length > 0 && (
                                    <div className="border-t border-gray-200 pt-4">
                                      <h5 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                                        <Clock className="h-4 w-4 mr-2 text-gray-500" />
                                        Saved growth charts
                                      </h5>
                                      <ul className="space-y-2">
                                        {growthSnapshots.map((snapshot) => {
                                          const isActive = activeGrowthSnapshot?.id === snapshot.id
                                          const matchesCurrent =
                                            snapshot.stats_fingerprint ===
                                            computeStrengthStatsFingerprint(typeStats)
                                          return (
                                            <li
                                              key={snapshot.id}
                                              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                                                isActive
                                                  ? 'border-blue-300 bg-blue-50'
                                                  : 'border-gray-200 bg-white'
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setActiveGrowthSnapshot(snapshot)
                                                  setGrowthChartCached(matchesCurrent)
                                                }}
                                                className="text-left min-w-0 flex-1"
                                              >
                                                <span className="font-medium text-gray-900 block">
                                                  {new Date(snapshot.created_at).toLocaleString()}
                                                </span>
                                                <span className="text-xs text-gray-500">
                                                  {snapshot.exercise_count} exercises ·{' '}
                                                  {snapshot.stat_count} entries
                                                  {matchesCurrent ? ' · matches current stats' : ''}
                                                </span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleDeleteGrowthSnapshot(snapshot.id)
                                                }
                                                title="Delete saved chart"
                                                className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded"
                                              >
                                                <Trash2 className="h-4 w-4" />
                                              </button>
                                            </li>
                                          )
                                        })}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Workouts Tab */}
          {activeTab === 'workouts' && (
            <div className="space-y-6">
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center">
                    <Dumbbell className="h-5 w-5 mr-2 text-green-600" />
                    Workout Plans
                  </h3>
                  <button
                    onClick={generateWorkoutPlan}
                    disabled={generatingWorkoutPlan}
                    className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-60"
                  >
                    {generatingWorkoutPlan ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Zap className="h-4 w-4 mr-2" />
                    )}
                    {generatingWorkoutPlan ? 'Generating…' : 'Generate Workout Plan'}
                  </button>
                </div>

                {workoutPlans.length === 0 ? (
                  <div className="text-center py-12">
                    <Dumbbell className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No workout plans created
                    </h4>
                    <p className="text-gray-600 mb-4">
                      Generate a personalized workout plan based on your goals and stats
                    </p>
                    <button
                      onClick={generateWorkoutPlan}
                      disabled={generatingWorkoutPlan}
                      className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-60"
                    >
                      {generatingWorkoutPlan ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Zap className="h-4 w-4 mr-2" />
                      )}
                      {generatingWorkoutPlan ? 'Generating…' : 'Generate Your First Plan'}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {workoutPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className="border border-gray-200 rounded-lg overflow-hidden flex flex-col bg-white shadow-sm hover:shadow-md transition-shadow"
                      >
                        <button
                          type="button"
                          className="text-left p-5 flex-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500"
                          onClick={() => {
                            void refreshDashboardContext()
                            setModalWorkoutPlan(plan)
                            setWorkoutModalOpen(true)
                          }}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <h4 className="text-lg font-bold text-gray-900 pr-2">
                              {plan.plan_name}
                            </h4>
                            <span
                              className={`shrink-0 text-xs px-2 py-1 rounded-full ${
                                plan.difficulty_level === 'beginner'
                                  ? 'bg-green-100 text-green-800'
                                  : plan.difficulty_level === 'intermediate'
                                    ? 'bg-yellow-100 text-yellow-800'
                                    : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {plan.difficulty_level}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600 capitalize mb-1">
                            {plan.plan_type} · {plan.duration_weeks} weeks ·{' '}
                            {plan.frequency_per_week}x/week
                          </p>
                          {plan.created_at && (
                            <p className="text-xs text-gray-400 mb-3 flex items-center">
                              <Clock className="h-3 w-3 mr-1" />
                              Generated {new Date(plan.created_at).toLocaleString()}
                            </p>
                          )}
                          {plan.description && (
                            <p className="text-sm text-gray-500 line-clamp-2 mb-3">
                              {plan.description}
                            </p>
                          )}
                          <p className="text-sm text-green-700 font-medium">View full plan →</p>
                        </button>
                        <div className="border-t border-gray-100 px-5 py-3 flex justify-end bg-gray-50">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              deleteWorkoutPlan(plan.id)
                            }}
                            className="text-red-600 hover:text-red-800 text-sm inline-flex items-center gap-1"
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Nutrition Tab */}
          {activeTab === 'nutrition' && (
            <div className="space-y-6">
              {/* Diet Selection */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold flex items-center mb-4">
                  <Utensils className="h-5 w-5 mr-2 text-green-600" />
                  Diet Preferences
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Diet Type Selection */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">
                      Select Diet Type
                    </label>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {dietTypes.map((diet) => (
                        <label
                          key={diet.value}
                          className="flex items-start space-x-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
                        >
                          <input
                            type="radio"
                            name="diet_type"
                            value={diet.value}
                            checked={selectedDietType === diet.value}
                            onChange={(e) => {
                              const v = e.target.value
                              setSelectedDietType(v)
                              setSelectedDietLongDescription(dietLongDescriptions[v] || '')
                            }}
                            className="mt-1 h-4 w-4 text-green-600 focus:ring-green-500 border-gray-300"
                          />
                          <div className="flex-1">
                            <div className="font-medium text-gray-900">{diet.label}</div>
                            <div className="text-sm text-gray-500">{diet.description}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Diet Modifications */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">
                      Diet Modifications
                    </label>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {dietModifications.map((modification) => (
                        <label
                          key={modification}
                          className="flex items-center space-x-3 p-2 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedModifications.includes(modification)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedModifications([...selectedModifications, modification])
                              } else {
                                setSelectedModifications(
                                  selectedModifications.filter((m) => m !== modification)
                                )
                              }
                            }}
                            className="h-4 w-4 text-green-600 focus:ring-green-500 border-gray-300 rounded"
                          />
                          <span className="text-sm text-gray-700">{modification}</span>
                        </label>
                      ))}
                    </div>

                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-sm font-medium text-gray-700">
                          Custom Diet Modifications
                        </label>
                        <button
                          type="button"
                          onClick={() => setCustomModifications([...customModifications, ''])}
                          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                          aria-label="Add custom diet modification"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-2">
                        {customModifications.map((modification, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={modification}
                              onChange={(e) => {
                                const next = [...customModifications]
                                next[index] = e.target.value
                                setCustomModifications(next)
                              }}
                              placeholder="e.g. No shellfish, low sodium"
                              className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500"
                            />
                            {customModifications.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomModifications(
                                    customModifications.filter((_, i) => i !== index)
                                  )
                                }
                                className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50"
                                aria-label="Remove custom diet modification"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Diet description panel (appears when diet selected) */}
                {selectedDietType && (
                  <div className="mt-5">
                    <div className="border border-green-200 bg-green-50 module-info-panel rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="module-info-panel-title text-sm font-semibold text-gray-900">
                          Foods typically included (
                          {dietTypes.find((d) => d.value === selectedDietType)?.label})
                        </div>
                        <div className="module-info-panel-subtitle text-xs text-gray-600">
                          Use this as a guide, not a rulebook.
                        </div>
                      </div>
                      <div className="module-info-panel-body text-sm text-gray-700 whitespace-pre-wrap">
                        {selectedDietLongDescription ||
                          dietTypes.find((d) => d.value === selectedDietType)?.description ||
                          'Select a diet above to see a fuller guide to typical foods.'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Save preferences */}
                <div className="mt-5 flex justify-end">
                  <button
                    onClick={saveDietPreferences}
                    disabled={savingDietPrefs}
                    className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {savingDietPrefs ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    Save Diet Preferences
                  </button>
                </div>
              </div>

              {/* Nutrition Plans Display */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center">
                    <Utensils className="h-5 w-5 mr-2 text-green-600" />
                    Your Nutrition Plans
                  </h3>
                  <button
                    onClick={generateNutritionPlan}
                    disabled={isLoading}
                    className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <Zap className="h-4 w-4 mr-2" />
                    )}
                    Generate Nutrition Plan
                  </button>
                </div>

                {nutritionPlans.length === 0 ? (
                  <div className="text-center py-12">
                    <Utensils className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h4 className="text-lg font-medium text-gray-900 mb-2">
                      No nutrition plans created
                    </h4>
                    <p className="text-gray-600">
                      Generate a personalized nutrition plan based on your goals and body analysis
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {nutritionPlans.map((plan) => (
                      <div key={plan.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-1">
                          <h4 className="font-medium text-gray-900">{plan.plan_name}</h4>
                          <div className="flex items-center gap-2">
                            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded capitalize">
                              {plan.plan_type.replace('_', ' ')}
                            </span>
                            <button
                              onClick={() => setEditingNutritionPlan(plan)}
                              title="Edit plan"
                              className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteNutritionPlan(plan.id)}
                              title="Delete plan"
                              className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        {plan.created_at && (
                          <p className="text-xs text-gray-400 mb-2 flex items-center">
                            <Clock className="h-3 w-3 mr-1" />
                            Generated {new Date(plan.created_at).toLocaleString()}
                          </p>
                        )}
                        {plan.diet_type && (
                          <div className="mb-2">
                            <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">
                              {dietTypes.find((d) => d.value === plan.diet_type)?.label ||
                                plan.diet_type}
                            </span>
                          </div>
                        )}
                        {plan.diet_modifications && plan.diet_modifications.length > 0 && (
                          <div className="mb-2">
                            <p className="text-xs text-gray-500 mb-1">Modifications:</p>
                            <div className="flex flex-wrap gap-1">
                              {plan.diet_modifications.map((mod, index) => (
                                <span
                                  key={index}
                                  className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded"
                                >
                                  {mod}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {plan.description && (
                          <p className="text-sm text-gray-600 mb-3">{plan.description}</p>
                        )}

                        {plan.meal_plan ? (
                          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-4">
                            <h5 className="font-medium text-gray-900 mb-3 flex items-center">
                              <Calendar className="h-4 w-4 mr-2 text-green-700" />
                              Weekly Meal Plan
                            </h5>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                              {Object.entries(plan.meal_plan).map(([day, meals]) => (
                                <div
                                  key={day}
                                  className="bg-white rounded-lg p-3 border border-green-100"
                                >
                                  <h6 className="font-medium text-gray-900 capitalize mb-2">
                                    {day}
                                  </h6>
                                  <div className="space-y-1 text-gray-700">
                                    {meals.breakfast && (
                                      <div>
                                        <span className="font-medium text-gray-900">
                                          Breakfast:
                                        </span>{' '}
                                        {meals.breakfast}
                                      </div>
                                    )}
                                    {meals.lunch && (
                                      <div>
                                        <span className="font-medium text-gray-900">Lunch:</span>{' '}
                                        {meals.lunch}
                                      </div>
                                    )}
                                    {meals.dinner && (
                                      <div>
                                        <span className="font-medium text-gray-900">Dinner:</span>{' '}
                                        {meals.dinner}
                                      </div>
                                    )}
                                    {meals.snacks && (
                                      <div>
                                        <span className="font-medium text-gray-900">Snacks:</span>{' '}
                                        {Array.isArray(meals.snacks)
                                          ? meals.snacks.join(', ')
                                          : meals.snacks}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                            This plan has macros only. Regenerate after saving diet preferences to
                            get diet-specific meal recommendations.
                          </div>
                        )}

                        <div className="border-t border-gray-100 pt-3">
                          {plan.daily_calories && (
                            <p className="text-sm text-gray-600 mb-2">
                              Daily Calories: {plan.daily_calories}
                            </p>
                          )}
                          <div className="grid grid-cols-3 gap-2 text-sm">
                            {plan.protein_grams && (
                              <div className="text-center">
                                <p className="font-medium">{plan.protein_grams}g</p>
                                <p className="text-xs text-gray-500">Protein</p>
                              </div>
                            )}
                            {plan.carbs_grams && (
                              <div className="text-center">
                                <p className="font-medium">{plan.carbs_grams}g</p>
                                <p className="text-xs text-gray-500">Carbs</p>
                              </div>
                            )}
                            {plan.fat_grams && (
                              <div className="text-center">
                                <p className="font-medium">{plan.fat_grams}g</p>
                                <p className="text-xs text-gray-500">Fat</p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Shopping List */}
                        {plan.shopping_list && (
                          <div className="mt-4 space-y-4">
                            <div className="border-t pt-4">
                              <h5 className="font-medium text-gray-900 mb-3 flex items-center">
                                <Utensils className="h-4 w-4 mr-2 text-green-600" />
                                Shopping List
                              </h5>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {Object.entries(plan.shopping_list).map(([category, items]) => {
                                  if (
                                    category === 'total_estimated_cost' ||
                                    category === 'store_recommendations'
                                  )
                                    return null
                                  return (
                                    <div key={category} className="bg-green-50 rounded-lg p-3">
                                      <h6 className="font-medium text-green-900 capitalize mb-2">
                                        {category}
                                      </h6>
                                      <div className="space-y-1">
                                        {Array.isArray(items) &&
                                          items.map((item: any, index: number) => (
                                            <div
                                              key={index}
                                              className="text-sm text-gray-700 flex justify-between"
                                            >
                                              <span>
                                                {item.item} ({item.quantity})
                                              </span>
                                              <span className="font-medium text-green-600">
                                                {item.estimated_cost}
                                              </span>
                                            </div>
                                          ))}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>

                              {(plan.shopping_list as { total_estimated_cost?: string })
                                .total_estimated_cost && (
                                <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                                  <div className="flex justify-between items-center">
                                    <span className="font-medium text-blue-900">
                                      Total Estimated Cost:
                                    </span>
                                    <span className="text-lg font-bold text-blue-600">
                                      {
                                        (
                                          plan.shopping_list as {
                                            total_estimated_cost?: string
                                          }
                                        ).total_estimated_cost
                                      }
                                    </span>
                                  </div>
                                </div>
                              )}

                              {Array.isArray(
                                (plan.shopping_list as { store_recommendations?: unknown[] })
                                  .store_recommendations
                              ) && (
                                <div className="mt-4">
                                  <h6 className="font-medium text-gray-900 mb-2">
                                    Store Recommendations:
                                  </h6>
                                  <div className="space-y-2">
                                    {(
                                      plan.shopping_list as {
                                        store_recommendations: Array<{
                                          store: string
                                          reason: string
                                          estimated_savings: string
                                        }>
                                      }
                                    ).store_recommendations.map((store, index) => (
                                      <div
                                        key={index}
                                        className="flex justify-between items-center p-2 bg-yellow-50 rounded"
                                      >
                                        <div>
                                          <span className="font-medium text-yellow-900">
                                            {store.store}
                                          </span>
                                          <p className="text-sm text-yellow-700">{store.reason}</p>
                                        </div>
                                        <span className="text-sm font-medium text-yellow-600">
                                          {store.estimated_savings}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        <PlanActionSuggestions
                          planType="nutrition"
                          plan={{
                            plan_name: plan.plan_name,
                            plan_type: plan.plan_type,
                            diet_type: plan.diet_type,
                            daily_calories: plan.daily_calories,
                            protein_grams: plan.protein_grams,
                            carbs_grams: plan.carbs_grams,
                            fat_grams: plan.fat_grams,
                            meal_frequency: (plan as any).meal_frequency,
                            description: plan.description,
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Shopping List & Zipcode */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold flex items-center mb-4">
                  <ShoppingCart className="h-5 w-5 mr-2 text-green-600" />
                  Shopping List
                </h3>
                <p className="text-sm text-gray-600 mb-4">
                  Build a best-value weekly shopping list for one store near you, aligned with your
                  saved diet preferences
                  {nutritionPlans.length > 0 ? ' and selected nutrition plan' : ''}.
                </p>

                {nutritionPlans.length > 1 && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Nutrition plan to shop for
                    </label>
                    <select
                      value={selectedShoppingPlanId}
                      onChange={(e) => setSelectedShoppingPlanId(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    >
                      {nutritionPlans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.plan_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Zipcode</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={zipcode}
                    onChange={(e) => setZipcode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder="Enter your zipcode (e.g., 90210)"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    We pick the single best-value store in this area for your list
                  </p>
                </div>

                <div className="flex justify-end mb-6">
                  <button
                    onClick={generateShoppingList}
                    disabled={generatingShoppingList}
                    className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {generatingShoppingList ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <ShoppingCart className="h-4 w-4 mr-2" />
                    )}
                    Generate Shopping List
                  </button>
                </div>

                {generatedShoppingList && (
                  <div className="border-t pt-6 space-y-4">
                    {(
                      generatedShoppingList as {
                        recommended_store?: { store?: string; reason?: string; zipcode?: string }
                      }
                    ).recommended_store?.store && (
                      <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                        <p className="text-sm font-semibold text-green-900">Recommended store</p>
                        <p className="text-lg font-bold text-gray-900 mt-1">
                          {
                            (
                              generatedShoppingList as {
                                recommended_store: { store: string; zipcode?: string }
                              }
                            ).recommended_store.store
                          }
                          {(generatedShoppingList as { recommended_store?: { zipcode?: string } })
                            .recommended_store?.zipcode && (
                            <span className="text-sm font-normal text-gray-600 ml-2">
                              (zip{' '}
                              {
                                (
                                  generatedShoppingList as {
                                    recommended_store: { zipcode: string }
                                  }
                                ).recommended_store.zipcode
                              }
                              )
                            </span>
                          )}
                        </p>
                        <p className="text-sm text-green-800 mt-1">
                          {
                            (
                              generatedShoppingList as {
                                recommended_store: { reason: string }
                              }
                            ).recommended_store.reason
                          }
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {Object.entries(generatedShoppingList).map(([category, items]) => {
                        if (
                          category === 'total_estimated_cost' ||
                          category === 'store_recommendations' ||
                          category === 'recommended_store'
                        )
                          return null
                        return (
                          <div key={category} className="bg-green-50 rounded-lg p-3">
                            <h6 className="font-medium text-green-900 capitalize mb-2">
                              {category}
                            </h6>
                            <div className="space-y-1">
                              {Array.isArray(items) &&
                                items.map(
                                  (
                                    item: {
                                      item?: string
                                      quantity?: string
                                      estimated_cost?: string
                                    },
                                    index: number
                                  ) => (
                                    <div
                                      key={index}
                                      className="text-sm text-gray-700 flex justify-between gap-2"
                                    >
                                      <span>
                                        {item.item} ({item.quantity})
                                      </span>
                                      <span className="font-medium text-green-600 shrink-0">
                                        {item.estimated_cost}
                                      </span>
                                    </div>
                                  )
                                )}
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {(generatedShoppingList as { total_estimated_cost?: string })
                      .total_estimated_cost && (
                      <div className="p-3 bg-blue-50 rounded-lg">
                        <div className="flex justify-between items-center">
                          <span className="font-medium text-blue-900">Total estimated cost:</span>
                          <span className="text-lg font-bold text-blue-600">
                            {
                              (generatedShoppingList as { total_estimated_cost: string })
                                .total_estimated_cost
                            }
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Progress Tab */}
          {activeTab === 'progress' && (
            <div className="space-y-6">
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold mb-4 flex items-center">
                  <TrendingUp className="h-5 w-5 mr-2 text-green-600" />
                  Progress Tracking
                </h3>
                <p className="text-sm text-gray-600 mb-6">
                  Timestamped stats and biometrics: we highlight improvements and dips versus your
                  prior entries so you can see trajectory, not just single numbers.
                </p>
                <FitnessProgressPanel fitnessStats={fitnessStats} biometrics={biometrics} />
              </div>
            </div>
          )}
        </div>
      </div>

      <WorkoutPlanModal
        plan={modalWorkoutPlan}
        open={workoutModalOpen && !!modalWorkoutPlan}
        onClose={() => {
          setWorkoutModalOpen(false)
          setModalWorkoutPlan(null)
        }}
        fitnessGoals={fitnessGoals.filter((g) => !g.completed_at && g.is_active !== false)}
        dashboardGoals={dashboardGoals}
        fitnessStats={fitnessStats}
        latestBiometric={biometrics[0] ?? null}
        onExerciseClick={handleExerciseClick}
        onGoNutrition={() => setActiveTab('nutrition')}
      />

      {/* Image Upload Modal */}
      {showImageUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Upload Body Photo</h3>
              <button
                onClick={() => setShowImageUpload(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Photo Type</label>
                <select className="w-full border border-gray-300 rounded-lg px-3 py-2">
                  <option value="front">Front View</option>
                  <option value="side">Side View</option>
                  <option value="back">Back View</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Target Areas of Improvement
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {targetAreas.map((area) => (
                    <label key={area} className="flex items-center">
                      <input
                        type="checkbox"
                        checked={selectedTargetAreas.includes(area)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedTargetAreas([...selectedTargetAreas, area])
                          } else {
                            setSelectedTargetAreas(selectedTargetAreas.filter((a) => a !== area))
                          }
                        }}
                        className="mr-2"
                      />
                      <span className="text-sm">{area}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Desired Body Type
                </label>
                <select
                  value={selectedBodyType}
                  onChange={(e) => setSelectedBodyType(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="">Select body type goal</option>
                  {bodyTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Height (inches)
                  </label>
                  <input
                    type="number"
                    value={heightInches}
                    onChange={(e) => setHeightInches(e.target.value)}
                    placeholder="e.g., 70"
                    min="48"
                    max="96"
                    step="0.1"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Weight (lbs)
                  </label>
                  <input
                    type="number"
                    value={weightLbs}
                    onChange={(e) => setWeightLbs(e.target.value)}
                    placeholder="e.g., 150"
                    min="50"
                    max="500"
                    step="0.1"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Upload Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                      handleImageUpload(file, 'front')
                    }
                  }}
                />
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={() => setShowImageUpload(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setShowImageUpload(false)}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  Upload
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Goal Form Modal */}
      {showGoalForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                {editingGoal ? 'Edit Fitness Goal' : 'Set Fitness Goal'}
              </h3>
              <button onClick={closeGoalForm} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              key={editingGoal?.id || 'new'}
              onSubmit={(e) => {
                e.preventDefault()
                const formData = new FormData(e.target as HTMLFormElement)
                const goalData = {
                  goal_type: formData.get('goal_type'),
                  target_weight: formData.get('target_weight')
                    ? parseFloat(formData.get('target_weight') as string)
                    : undefined,
                  current_weight: formData.get('current_weight')
                    ? parseFloat(formData.get('current_weight') as string)
                    : undefined,
                  target_areas: Array.from(
                    document.querySelectorAll('input[name="target_areas"]:checked')
                  ).map((input: any) => input.value),
                  timeline_weeks: parseInt(formData.get('timeline_weeks') as string) || 12,
                  priority_level: formData.get('priority_level') || 'medium',
                  description: formData.get('description') || undefined,
                }
                handleGoalSubmit(goalData)
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Goal Type</label>
                <select
                  name="goal_type"
                  required
                  defaultValue={editingGoal?.goal_type || ''}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="">Select goal type</option>
                  {goalTypes.map((type) => (
                    <option key={type} value={type.toLowerCase().replace(' ', '_')}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Current Weight (lbs)
                  </label>
                  <input
                    type="number"
                    name="current_weight"
                    defaultValue={editingGoal?.current_weight ?? ''}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="150"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Target Weight (lbs)
                  </label>
                  <input
                    type="number"
                    name="target_weight"
                    defaultValue={editingGoal?.target_weight ?? ''}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="140"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Target Areas</label>
                <div className="grid grid-cols-3 gap-2">
                  {targetAreas.map((area) => (
                    <label key={area} className="flex items-center">
                      <input
                        type="checkbox"
                        name="target_areas"
                        value={area}
                        defaultChecked={editingGoal?.target_areas?.includes(area)}
                        className="mr-2"
                      />
                      <span className="text-sm">{area}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Timeline (weeks)
                  </label>
                  <input
                    type="number"
                    name="timeline_weeks"
                    defaultValue={editingGoal?.timeline_weeks ?? 12}
                    min={1}
                    max={52}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                  <select
                    name="priority_level"
                    defaultValue={editingGoal?.priority_level || 'medium'}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Goal Description
                </label>
                <textarea
                  name="description"
                  rows={3}
                  defaultValue={editingGoal?.description || ''}
                  placeholder="Describe your specific fitness goals, motivations, and any special considerations..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <p className="text-xs text-gray-500 mt-1">
                  This description will help AI generate more personalized workout plans
                </p>
              </div>

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={closeGoalForm}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center justify-center"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  {editingGoal ? 'Save Changes' : 'Create Goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stats Form Modal */}
      {showStatsForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Log Fitness Stats</h3>
              <button
                onClick={() => setShowStatsForm(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const formData = new FormData(e.target as HTMLFormElement)
                const statsData = {
                  stats: [
                    {
                      stat_type: formData.get('stat_type'),
                      exercise_name: formData.get('exercise_name'),
                      measurement_value: parseFloat(formData.get('measurement_value') as string),
                      measurement_unit: formData.get('measurement_unit'),
                      rep_range: formData.get('rep_range') || undefined,
                      notes: formData.get('notes') || undefined,
                    },
                  ],
                }
                handleStatsSubmit(statsData)
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Stat Type</label>
                <select
                  name="stat_type"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="">Select stat type</option>
                  {statTypes.map((type) => (
                    <option key={type.type} value={type.type}>
                      {type.type.charAt(0).toUpperCase() + type.type.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Exercise</label>
                <select
                  name="exercise_name"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="">Select exercise</option>
                  {statTypes.map((type) =>
                    type.exercises.map((exercise) => (
                      <option key={exercise} value={exercise}>
                        {exercise}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Value</label>
                  <input
                    type="number"
                    name="measurement_value"
                    step="0.1"
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="135"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Unit</label>
                  <select
                    name="measurement_unit"
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="">Select unit</option>
                    <option value="lbs">lbs</option>
                    <option value="kg">kg</option>
                    <option value="reps">reps</option>
                    <option value="seconds">seconds</option>
                    <option value="minutes">minutes</option>
                    <option value="miles">miles</option>
                    <option value="inches">inches</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Rep Range (optional)
                </label>
                <input
                  type="text"
                  name="rep_range"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  placeholder="8-12"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes (optional)
                </label>
                <textarea
                  name="notes"
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  placeholder="Any additional notes..."
                />
              </div>

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={() => setShowStatsForm(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center justify-center"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Log Stats
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Stats Form Modal */}
      {showEditStatForm && editingStat && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold">Update Measurement</h3>
              <button
                onClick={() => {
                  setShowEditStatForm(false)
                  setEditingStat(null)
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Logs a new dated entry. Your previous entry stays in the log so you can track growth
              over time.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const formData = new FormData(e.target as HTMLFormElement)
                const updatedStat = {
                  id: editingStat.id,
                  stat_type: formData.get('stat_type'),
                  exercise_name: formData.get('exercise_name'),
                  measurement_value: parseFloat(formData.get('measurement_value') as string),
                  measurement_unit: formData.get('measurement_unit'),
                  rep_range: formData.get('rep_range') || undefined,
                  notes: formData.get('notes') || undefined,
                }
                handleUpdateStat(updatedStat)
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Stat Type</label>
                <select
                  name="stat_type"
                  defaultValue={editingStat.stat_type}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="">Select stat type</option>
                  {statTypes.map((type) => (
                    <option key={type.type} value={type.type}>
                      {type.type.charAt(0).toUpperCase() + type.type.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Exercise</label>
                <select
                  name="exercise_name"
                  defaultValue={editingStat.exercise_name}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="">Select exercise</option>
                  {statTypes.map((type) =>
                    type.exercises.map((exercise) => (
                      <option key={exercise} value={exercise}>
                        {exercise}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Value</label>
                  <input
                    type="number"
                    name="measurement_value"
                    defaultValue={editingStat.measurement_value}
                    step="0.1"
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="135"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Unit</label>
                  <select
                    name="measurement_unit"
                    defaultValue={editingStat.measurement_unit}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="">Select unit</option>
                    <option value="lbs">lbs</option>
                    <option value="kg">kg</option>
                    <option value="reps">reps</option>
                    <option value="seconds">seconds</option>
                    <option value="minutes">minutes</option>
                    <option value="miles">miles</option>
                    <option value="inches">inches</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Rep Range (optional)
                </label>
                <input
                  type="text"
                  name="rep_range"
                  defaultValue={editingStat.rep_range || ''}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  placeholder="8-12"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes (optional)
                </label>
                <textarea
                  name="notes"
                  rows={3}
                  defaultValue={editingStat.notes || ''}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  placeholder="Any additional notes..."
                />
              </div>

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditStatForm(false)
                    setEditingStat(null)
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Save New Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Nutrition Plan Modal */}
      {editingNutritionPlan && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Nutrition Plan</h3>
              <button
                onClick={() => setEditingNutritionPlan(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const fd = new FormData(e.target as HTMLFormElement)
                handleUpdateNutritionPlan({
                  id: editingNutritionPlan.id,
                  plan_name: (fd.get('plan_name') as string) || editingNutritionPlan.plan_name,
                  plan_type: (fd.get('plan_type') as string) || editingNutritionPlan.plan_type,
                  daily_calories: fd.get('daily_calories')
                    ? parseInt(fd.get('daily_calories') as string, 10)
                    : undefined,
                  protein_grams: fd.get('protein_grams')
                    ? parseInt(fd.get('protein_grams') as string, 10)
                    : undefined,
                  carbs_grams: fd.get('carbs_grams')
                    ? parseInt(fd.get('carbs_grams') as string, 10)
                    : undefined,
                  fat_grams: fd.get('fat_grams')
                    ? parseInt(fd.get('fat_grams') as string, 10)
                    : undefined,
                  description: (fd.get('description') as string) || undefined,
                })
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Plan Name</label>
                <input
                  name="plan_name"
                  defaultValue={editingNutritionPlan.plan_name}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Plan Type</label>
                <select
                  name="plan_type"
                  defaultValue={editingNutritionPlan.plan_type}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                >
                  <option value="weight_loss">Weight loss</option>
                  <option value="muscle_gain">Muscle gain</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="performance">Performance</option>
                  <option value="medical">Medical</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Daily Calories
                  </label>
                  <input
                    type="number"
                    name="daily_calories"
                    defaultValue={editingNutritionPlan.daily_calories ?? ''}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Protein (g)
                  </label>
                  <input
                    type="number"
                    name="protein_grams"
                    defaultValue={editingNutritionPlan.protein_grams ?? ''}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Carbs (g)</label>
                  <input
                    type="number"
                    name="carbs_grams"
                    defaultValue={editingNutritionPlan.carbs_grams ?? ''}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Fat (g)</label>
                  <input
                    type="number"
                    name="fat_grams"
                    defaultValue={editingNutritionPlan.fat_grams ?? ''}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                <textarea
                  name="description"
                  rows={4}
                  defaultValue={editingNutritionPlan.description || ''}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={() => setEditingNutritionPlan(null)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center justify-center"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Exercise Demonstration Modal */}
      {showExerciseModal && selectedExercise && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold text-gray-900">{selectedExercise}</h3>
                <button
                  onClick={() => setShowExerciseModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Exercise Image Placeholder */}
                <div className="bg-gray-100 rounded-lg p-8 text-center">
                  <ImageIcon className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600">
                    Exercise demonstration image for "{selectedExercise}" would be displayed here.
                  </p>
                  <p className="text-sm text-gray-500 mt-2">
                    This would show proper form and technique for performing the exercise.
                  </p>
                </div>

                {/* Exercise Instructions */}
                <div className="bg-blue-50 p-4 rounded-lg">
                  <h4 className="font-medium text-gray-900 mb-2">How to Perform:</h4>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li>• Start in the proper position</li>
                    <li>• Maintain good form throughout the movement</li>
                    <li>• Control the weight/movement</li>
                    <li>• Breathe properly during the exercise</li>
                    <li>• Complete the full range of motion</li>
                  </ul>
                </div>

                {/* Common Mistakes */}
                <div className="bg-red-50 p-4 rounded-lg">
                  <h4 className="font-medium text-gray-900 mb-2">Common Mistakes to Avoid:</h4>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li>• Using momentum instead of muscle control</li>
                    <li>• Not completing the full range of motion</li>
                    <li>• Holding your breath during the exercise</li>
                    <li>• Using too much weight too soon</li>
                  </ul>
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setShowExerciseModal(false)}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  Got it!
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
