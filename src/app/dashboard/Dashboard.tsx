'use client'

import { useState, useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  Target,
  CheckCircle,
  TrendingUp,
  Plus,
  Calendar,
  BarChart3,
  MessageSquare,
  ArrowLeft,
  Star,
  Activity,
  PieChart,
  Settings,
  ChevronRight,
  Play,
  Pause,
  X,
  Trash2,
  Brain,
  ChevronDown,
  ChevronUp,
  History,
  Eye,
  EyeOff,
  Lightbulb,
  Trophy,
  GraduationCap,
} from 'lucide-react'
import { openLifestacksAdvisor } from '@/lib/voice/advisor-events'
import { useAuth } from '@/contexts/auth-context'
import { useLanguage } from '@/contexts/language-context'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { Slider } from '@/components/ui/slider'
import { AccomplishmentsHistory } from '@/components/accomplishments/accomplishments-history'
import ManualPriorityForm from '@/components/priorities/manual-priority-form'
import ConversationalPriorityInput from '@/components/priorities/conversational-priority-input'
import HabitsSection from '@/components/habits/habits-section'
import EducationSection from '@/components/education/education-section'
import ActiveProjectsWidget from '@/components/dashboard/active-projects-widget'
import TaskAdvisor from '@/components/dashboard/task-advisor'
import { DraggableTasks } from '@/components/tasks/draggable-tasks'
import { DraggableProjectsGrid } from '@/components/projects/draggable-projects-grid'
import { ProjectCardContent } from '@/components/projects/project-card-content'
import {
  ProjectGoalLinkSelect,
  buildLinkableGoals,
  resolveLinkedGoalTitle,
} from '@/components/projects/project-goal-link-select'
import { WeeklyProgressReportModal } from '@/components/dashboard/weekly-progress-report-modal'
import { Leaderboard } from '@/components/dashboard/leaderboard'
import { WeeklyTrophyStar } from '@/components/dashboard/weekly-trophy-star'
import { Task, Goal, Habit, Priority } from '@/types'
import { DeletedPriorities } from '@/components/priorities/deleted-priorities'
import TrialStatusBanner from '@/components/trial/trial-status-banner'
import { VisionSection } from '@/components/dashboard/vision-section'
import { TranslatedText } from '@/components/i18n/translated-text'
import { useActivityTracking } from '@/hooks/use-activity-tracking'
import { useGuardedAsync } from '@/hooks/use-guarded-async'
import { parseIntFromForm } from '@/lib/form/numeric-input'
import { parseApiErrorResponse } from '@/lib/fetch/parse-api-error'
import { ExpandableDescription } from '@/components/ui/expandable-description'
import { NextStepWelcome } from '@/components/dream-catcher/next-step-welcome'
import { AppShell } from '@/components/layout/app-shell'
import { TodayAtAGlance } from '@/components/dashboard/today-at-a-glance'
import { UpcomingTimeline } from '@/components/dashboard/upcoming-timeline'
import { toDateInputValue } from '@/lib/dashboard/optional-iso-date'
import { formatCompactDate } from '@/lib/dashboard/glance'
import { UnderstandingMeter } from '@/components/about-me/understanding-meter'
import { useUnderstanding } from '@/components/about-me/use-understanding'

// Type definitions

// Category Item Component with Edit Functionality
interface CategoryItemProps {
  category: {
    id: string
    name: string
    description?: string
    color?: string | null
    icon_name?: string
  }
  categoryPoints: {
    current: number
    target: number
  }
  maxCategoryPoints: number
  onDelete?: (id: string) => void
  onUpdate?: (id: string, newName: string, newColor: string) => void
}

const CategoryItem = ({
  category,
  categoryPoints,
  maxCategoryPoints,
  onDelete,
  onUpdate,
}: CategoryItemProps) => {
  const [isEditing, setIsEditing] = useState(false)
  const [editedName, setEditedName] = useState(category.name)
  const [editedColor, setEditedColor] = useState(category.color || '#3B82F6')

  const handleSave = () => {
    if (editedName.trim() && onUpdate) {
      onUpdate(category.id, editedName.trim(), editedColor)
      setIsEditing(false)
    }
  }

  const handleCancel = () => {
    setEditedName(category.name)
    setEditedColor(category.color || '#3B82F6')
    setIsEditing(false)
  }

  if (isEditing) {
    return (
      <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg border-2 border-blue-300">
        <div className="flex items-center space-x-3 flex-1">
          <input
            type="color"
            value={editedColor}
            onChange={(e) => setEditedColor(e.target.value)}
            className="w-8 h-8 rounded cursor-pointer"
            title="Choose category color"
          />
          <input
            type="text"
            value={editedName}
            onChange={(e) => setEditedName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave()
              if (e.key === 'Escape') handleCancel()
            }}
            className="flex-1 px-2 py-1 text-sm font-medium border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Category name"
            autoFocus
          />
        </div>
        <div className="flex items-center space-x-1 ml-2">
          <button
            onClick={handleSave}
            className="p-1 text-green-600 hover:text-green-800 hover:bg-green-100 rounded transition-colors"
            title="Save changes"
          >
            <CheckCircle className="h-4 w-4" />
          </button>
          <button
            onClick={handleCancel}
            className="p-1 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors"
            title="Cancel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    )
  }

  // Calculate bar width based on points earned relative to highest category
  const barWidth =
    maxCategoryPoints > 0 ? Math.min((categoryPoints.current / maxCategoryPoints) * 100, 100) : 0

  return (
    <div className="p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors group">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-3 flex-1">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: category.color || '#3B82F6' }}
          />
          <span className="text-sm font-medium text-gray-900">{category.name}</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="text-right">
            <span className="text-sm font-bold text-gray-900">
              {categoryPoints.current.toLocaleString()}
            </span>
            <span className="text-xs text-gray-500 ml-1">pts</span>
          </div>
          <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => setIsEditing(true)}
              className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
              title="Edit category"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              onClick={() => onDelete?.(category.id)}
              className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
              title="Delete category"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: `${barWidth}%`,
            backgroundColor: category.color || '#3B82F6',
          }}
        />
      </div>
    </div>
  )
}

// Cascading Section Component
interface CascadingSectionProps {
  title: string
  icon: React.ReactNode
  isExpanded: boolean
  onToggle: () => void
  children: React.ReactNode
  className?: string
  id?: string
  t: (key: string, params?: Record<string, any>) => string
}

const CascadingSection = ({
  title,
  icon,
  isExpanded,
  onToggle,
  children,
  className = '',
  id,
  t,
}: CascadingSectionProps) => {
  return (
    <div
      id={id}
      className={`dashboard-cascade-section bg-white/70 backdrop-blur-sm border border-gray-200 rounded-lg shadow-lg ${id ? 'scroll-mt-20' : ''} ${className}`}
    >
      {/* Title Row - Double Click to Toggle */}
      <div
        className="dashboard-cascade-header p-6 pb-4 cursor-pointer select-none hover:bg-gray-50/50 transition-colors duration-200"
        onDoubleClick={onToggle}
        title="Double-click to expand/collapse"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {icon}
            <h2 className="text-xl font-semibold text-gray-800 dark:text-white">{title}</h2>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-xs text-gray-500">{t('actions.doubleClickToCascade')}</span>
            {isExpanded ? (
              <ChevronUp className="h-5 w-5 text-gray-400 transition-transform duration-200" />
            ) : (
              <ChevronDown className="h-5 w-5 text-gray-400 transition-transform duration-200" />
            )}
          </div>
        </div>
      </div>

      {/* Content - Animated Expand/Collapse */}
      <div
        className={`transition-all duration-300 ease-in-out ${
          isExpanded
            ? 'max-h-none overflow-visible opacity-100'
            : 'max-h-0 overflow-hidden opacity-0'
        }`}
      >
        <div className="px-6 pb-8">{children}</div>
      </div>
    </div>
  )
}

interface Week {
  id: string
  week_start: string
  week_end: string
  user_id: string
  created_at: string
  updated_at: string
}

// Progress Ring Component
interface ProgressRingProps {
  percentage: number
  size?: number
  strokeWidth?: number
  color?: string
}

const ProgressRing = ({
  percentage,
  size = 120,
  strokeWidth = 8,
  color = '#3B82F6',
}: ProgressRingProps) => {
  const radius = (size - strokeWidth) / 2
  const circumference = radius * 2 * Math.PI
  const strokeDasharray = circumference
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#E5E7EB"
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={strokeDasharray}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-in-out"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-2xl font-bold text-gray-900">{percentage}%</span>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const { logActivity } = useActivityTracking()
  const addTaskGuard = useGuardedAsync()
  const addGoalGuard = useGuardedAsync()
  const updateProjectGuard = useGuardedAsync()
  const { t, language } = useLanguage()
  const understanding = useUnderstanding()
  const searchParams = useSearchParams()
  const router = useRouter()
  // Gate brand-new users (empty dashboard, never onboarded) into Dream Catcher
  // instead of showing them a blank dashboard.
  const [onboardingGate, setOnboardingGate] = useState(true)
  const [trialUser, setTrialUser] = useState<{ email: string; name?: string } | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  /** Set when GET /api/projects is not OK so we don't mistake API failure for “no rows”. */
  const [projectsFetchError, setProjectsFetchError] = useState<string | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [currentWeek, setCurrentWeek] = useState<Week | null>(null)
  const [loading, setLoading] = useState(true)

  // Handle trial users
  useEffect(() => {
    const checkTrialStatus = async () => {
      const trialEmail = searchParams.get('trial_email')

      // Check URL parameter for trial email (legacy support)
      if (trialEmail && !user) {
        setTrialUser({ email: trialEmail })
        return
      }

      // Check authenticated user for trial subscription
      if (user?.email) {
        try {
          const response = await fetch(`/api/trial/create?email=${encodeURIComponent(user.email)}`)
          const data = await response.json()

          if (data.success && data.trial && data.trial.status === 'active') {
            const now = new Date()
            const trialEnd = new Date(data.trial.trial_end)

            if (now < trialEnd) {
              setTrialUser({ email: user.email })
            }
          }
        } catch (error) {
          console.error('Error checking trial status:', error)
        }
      }
    }

    checkTrialStatus()
  }, [searchParams, user])

  useEffect(() => {
    if (searchParams.get('onboarded') === 'true' && searchParams.get('lifePlan') === '1') {
      setShowLifePlanWelcome(true)
      router.replace('/dashboard', { scroll: false })
    }
  }, [searchParams, router])
  const [pointsData, setPointsData] = useState<{
    dailyPoints: number
    weeklyPoints: number
    dailyBreakdown: Array<{ date: string; points: number; dayName: string }>
  } | null>(null)
  const [pointsLoading, setPointsLoading] = useState(false)
  const [isCategorizing, setIsCategorizing] = useState(false)
  const [updatingProgress, setUpdatingProgress] = useState<string | null>(null)
  const [localProgress, setLocalProgress] = useState<Record<string, number>>({})
  const [showPointsDetails, setShowPointsDetails] = useState(false)
  const [showProgressReportModal, setShowProgressReportModal] = useState(false)
  const [userTimezone, setUserTimezone] = useState<string>('America/New_York') // Default to Eastern
  const [pointsHistory, setPointsHistory] = useState<Record<string, unknown>[]>([])
  const [strategicRecommendation, setStrategicRecommendation] = useState<{
    recommendation: string
    focusArea: string
    timestamp: string
  } | null>(null)
  const [strategicLoading, setStrategicLoading] = useState(false)
  const [expandedDescriptions, setExpandedDescriptions] = useState<Record<string, boolean>>({})
  const [currentDayName, setCurrentDayName] = useState<string>('')
  const [isClient, setIsClient] = useState(false)
  const [sectionVisibility, setSectionVisibility] = useState({
    priorities: true,
    goals: true,
    projects: true,
    tasks: true,
    habits: true,
    education: true,
    accomplishments: true,
    categories: true,
  })

  // State for cascading/accordion functionality
  const [expandedSections, setExpandedSections] = useState({
    priorities: true,
    goals: true,
    projects: true,
    tasks: true,
    habits: true,
    education: true,
    accomplishments: true,
    categories: true,
  })
  const [highLevelGoals, setHighLevelGoals] = useState<Record<string, unknown>[]>([])
  const [priorities, setPriorities] = useState<Record<string, unknown>[]>([])
  const [budgetGoalRecommendations, setBudgetGoalRecommendations] = useState<
    Record<string, unknown>[]
  >([])
  const [showAddGoal, setShowAddGoal] = useState(false)
  const [showAddHighLevelGoal, setShowAddHighLevelGoal] = useState(false)
  const [dashboardCategories, setDashboardCategories] = useState<
    Array<{
      id: string
      name: string
      description?: string
      color?: string
      icon_name?: string
    }>
  >([])
  const [showAddCategory, setShowAddCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [showAddTask, setShowAddTask] = useState(false)
  const [showCompleted, setShowCompleted] = useState(false)
  const [showCompletedGoals, setShowCompletedGoals] = useState(false)
  const [completedProjects, setCompletedProjects] = useState<Goal[]>([])
  const [completedGoals, setCompletedGoals] = useState<Record<string, unknown>[]>([])
  const [completedTasks, setCompletedTasks] = useState<Task[]>([])
  const [allTasks, setAllTasks] = useState<Task[]>([])
  const [showEditGoal, setShowEditGoal] = useState(false)
  const [showEditHighLevelGoal, setShowEditHighLevelGoal] = useState(false)
  const [showEditTask, setShowEditTask] = useState(false)
  const [showEditPriority, setShowEditPriority] = useState(false)
  const [showDeletedPriorities, setShowDeletedPriorities] = useState(false)
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editingPriority, setEditingPriority] = useState<Record<string, unknown> | null>(null)
  const [accomplishments, setAccomplishments] = useState<Record<string, unknown>[]>([])
  const [showAccomplishmentsHistory, setShowAccomplishmentsHistory] = useState(false)
  const [showManualPriorityForm, setShowManualPriorityForm] = useState(false)
  const [showConversationalPriorityInput, setShowConversationalPriorityInput] = useState(false)
  const [showLifePlanWelcome, setShowLifePlanWelcome] = useState(false)
  const [shellProfile, setShellProfile] = useState<{
    firstName: string
    avatarUrl: string | null
    greeting: 'morning' | 'afternoon' | 'evening'
  } | null>(null)
  const [newGoal, setNewGoal] = useState({
    title: '',
    description: '',
    category: 'other',
    target_points: '10',
    goal_id: '',
    deadline: '',
  })
  const [editProjectGoalId, setEditProjectGoalId] = useState('')

  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    category: 'other',
    points_value: '5',
    weekly_goal_id: '',
    due_date: '',
  })

  // Fetch data on component mount
  useEffect(() => {
    fetchDashboardData()
    fetchUserTimezone()
    if (user) {
      fetchStrategicRecommendations()
    }
  }, [user])

  useEffect(() => {
    const refresh = () => {
      void fetchDashboardData()
    }
    window.addEventListener('dashboard-refreshed', refresh)
    window.addEventListener('tasks-refreshed', refresh)
    return () => {
      window.removeEventListener('dashboard-refreshed', refresh)
      window.removeEventListener('tasks-refreshed', refresh)
    }
  }, [])

  useEffect(() => {
    const applyHash = () => {
      if (typeof window === 'undefined') return
      if (window.location.hash === '#tasks') {
        setExpandedSections((prev) => ({ ...prev, tasks: true }))
        setSectionVisibility((prev) => ({ ...prev, tasks: true }))
        requestAnimationFrame(() => {
          document.getElementById('tasks')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        })
      }
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [])

  useEffect(() => {
    if (user) {
      fetchStrategicRecommendations()
    }
  }, [language, user])

  // First-login routing: send users with an empty, never-started dashboard through
  // the Dream Catcher onboarding so they don't land on a blank dashboard.
  useEffect(() => {
    if (!user) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/assistant/onboarding/status')
        if (!res.ok) {
          if (!cancelled) setOnboardingGate(false)
          return
        }
        const data = await res.json()
        const status = data?.onboarding?.status
        if (!cancelled && data?.isEmptyDashboard && status === 'not_started') {
          router.replace('/modules/dream-catcher?newUser=true')
          return // keep the gate up (spinner) while we navigate away
        }
      } catch {
        /* never trap the user behind a failed check */
      }
      if (!cancelled) setOnboardingGate(false)
    })()
    return () => {
      cancelled = true
    }
  }, [user, router])

  // Initialize client-side state to prevent hydration mismatches
  useEffect(() => {
    setIsClient(true)
    setCurrentDayName(
      new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        timeZone: userTimezone,
      })
    )
  }, [userTimezone])

  const toggleSectionVisibility = (section: keyof typeof sectionVisibility) => {
    setSectionVisibility((prev) => ({
      ...prev,
      [section]: !prev[section],
    }))
  }

  // Toggle cascading/accordion functionality
  const toggleSectionExpansion = (section: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }))
  }

  // Fetch dashboard categories
  const fetchCategories = async () => {
    try {
      const response = await fetch('/api/dashboard-categories')
      if (response.ok) {
        const data = await response.json()
        setDashboardCategories(data.categories || [])
      }
    } catch (error) {
      console.error('Error fetching categories:', error)
    }
  }

  // Add new category
  const addCategory = async () => {
    if (!newCategoryName.trim()) return

    try {
      const response = await fetch('/api/dashboard-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCategoryName.trim(),
          color: '#3B82F6',
        }),
      })

      if (response.ok) {
        setNewCategoryName('')
        setShowAddCategory(false)
        await fetchCategories()
      }
    } catch (error) {
      console.error('Error adding category:', error)
    }
  }

  // Delete category
  const deleteCategory = async (categoryId: string) => {
    if (!confirm('Are you sure you want to delete this category?')) return

    try {
      const response = await fetch(`/api/dashboard-categories/${categoryId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        await fetchCategories()
      }
    } catch (error) {
      console.error('Error deleting category:', error)
    }
  }

  const updateCategory = async (categoryId: string, newName: string, newColor: string) => {
    try {
      const response = await fetch(`/api/dashboard-categories/${categoryId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: newName,
          color: newColor,
        }),
      })

      if (response.ok) {
        await fetchCategories()
      }
    } catch (error) {
      console.error('Error updating category:', error)
    }
  }

  const fetchDashboardData = async () => {
    try {
      setLoading(true)

      // Fetch current week
      const weekResponse = await fetch('/api/weeks')
      if (weekResponse.ok) {
        const weekData = await weekResponse.json()
        if (weekData.weeks && weekData.weeks.length > 0) {
          setCurrentWeek(weekData.weeks[0])
        }
      }

      // Fetch dashboard categories
      await fetchCategories()

      // Fetch dashboard projects (`projects` table)
      const projectsResponse = await fetch('/api/projects', { credentials: 'same-origin' })
      if (projectsResponse.ok) {
        setProjectsFetchError(null)
        const projectsData = await projectsResponse.json()
        const allProjects = projectsData.projects || []
        // Separate active and completed projects
        const activeProjects = allProjects.filter((project: any) => !project.is_completed)
        const completedProjects = allProjects.filter((project: any) => project.is_completed)
        setGoals(activeProjects)
        setCompletedProjects(completedProjects)
      } else {
        let body: unknown = null
        try {
          body = await projectsResponse.json()
        } catch {
          body = await projectsResponse.text()
        }
        console.error('Failed to fetch projects:', projectsResponse.status, body)
        const hint =
          projectsResponse.status === 401
            ? 'Try refreshing the page or signing out and back in.'
            : ''
        const detail =
          typeof body === 'object' &&
          body !== null &&
          'error' in body &&
          typeof (body as { error: unknown }).error === 'string'
            ? (body as { error: string }).error
            : typeof body === 'string' && body
              ? body.slice(0, 200)
              : ''
        setProjectsFetchError(
          [`Could not load projects (HTTP ${projectsResponse.status}).`, detail, hint]
            .filter(Boolean)
            .join(' ')
        )
      }

      // Fetch tasks
      const tasksResponse = await fetch('/api/tasks')
      if (tasksResponse.ok) {
        const tasksData = await tasksResponse.json()
        const allTasksData = tasksData.tasks || []
        // Store all tasks for accurate counting
        setAllTasks(allTasksData)
        // Separate active and completed tasks
        const activeTasks = allTasksData.filter((task: any) => task.status !== 'completed')
        const completedTasks = allTasksData.filter((task: any) => task.status === 'completed')
        setTasks(activeTasks)
        setCompletedTasks(completedTasks)
      }

      // Fetch points data
      console.log('Fetching points data...')
      setPointsLoading(true)
      const pointsResponse = await fetch('/api/points')
      console.log('Points response status:', pointsResponse.status)

      if (pointsResponse.ok) {
        const pointsData = await pointsResponse.json()
        console.log('Points data received:', pointsData)
        console.log('Setting points data state with:', {
          dailyPoints: pointsData.dailyPoints,
          weeklyPoints: pointsData.weeklyPoints,
          dailyBreakdown: pointsData.dailyBreakdown,
        })
        setPointsData(pointsData)
      } else {
        const errorData = await pointsResponse.json()
        console.error('Points API error:', errorData)
      }
      setPointsLoading(false)

      // Fetch accomplishments
      await fetchAccomplishments()

      // Fetch goals and priorities
      await fetchHighLevelGoals()
      await fetchBudgetGoalRecommendations()
      if (user) {
        await fetchPriorities()
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    } finally {
      setLoading(false)
      // Notify sibling widgets (timeline, glance) without re-entering fetchDashboardData.
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dashboard-data-loaded'))
      }
    }
  }

  const fetchAccomplishments = async () => {
    try {
      const response = await fetch('/api/accomplishments?limit=5')
      if (response.ok) {
        const data = await response.json()
        setAccomplishments(data.accomplishments || [])
      }
    } catch (error) {
      console.error('Error fetching accomplishments:', error)
    }
  }

  const fetchPointsHistory = async () => {
    try {
      const response = await fetch('/api/points/history')
      if (response.ok) {
        const data = await response.json()
        setPointsHistory(data.history || [])
      }
    } catch (error) {
      console.error('Error fetching points history:', error)
    }
  }

  const fetchHighLevelGoals = async () => {
    try {
      const response = await fetch('/api/goals')
      if (response.ok) {
        const data = await response.json()
        const allGoals = data.goals || []
        // Separate active and completed goals
        const activeGoals = allGoals.filter((goal: any) => goal.status !== 'completed')
        const completedGoals = allGoals.filter((goal: any) => goal.status === 'completed')
        setHighLevelGoals(activeGoals)
        setCompletedGoals(completedGoals)
      }
    } catch (error) {
      console.error('Error fetching high-level goals:', error)
    }
  }

  const fetchBudgetGoalRecommendations = async () => {
    try {
      const response = await fetch('/api/budget/goals/recommendations')
      if (response.ok) {
        const data = await response.json()
        setBudgetGoalRecommendations(data.recommendations || [])
      }
    } catch (error) {
      console.error('Error fetching budget goal recommendations:', error)
    }
  }

  const handleAddBudgetGoalToDashboard = async (budgetGoalId: string) => {
    try {
      const response = await fetch('/api/budget/goals/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budget_goal_id: budgetGoalId }),
      })

      if (response.ok) {
        // Refresh goals and recommendations
        await fetchHighLevelGoals()
        await fetchBudgetGoalRecommendations()
        alert('✅ Goal added to dashboard!')
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to add goal to dashboard')
      }
    } catch (error) {
      console.error('Error adding budget goal to dashboard:', error)
      alert('Failed to add goal to dashboard')
    }
  }

  const handleDismissBudgetGoalRecommendation = async (budgetGoalId: string) => {
    try {
      const response = await fetch('/api/budget/goals/recommendations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budget_goal_id: budgetGoalId }),
      })

      if (response.ok) {
        setBudgetGoalRecommendations((prev) => prev.filter((rec) => rec.id !== budgetGoalId))
      } else {
        const error = await response.json()
        alert(error.error || 'Failed to dismiss recommendation')
      }
    } catch (error) {
      console.error('Error dismissing budget goal recommendation:', error)
      alert('Failed to dismiss recommendation')
    }
  }

  const fetchPriorities = async (skipSync = false) => {
    try {
      console.log('Fetching priorities...')
      // DISABLED: Automatic sync is causing duplicates
      // Sync will only run when manually triggered via button

      // Then fetch all priorities
      const response = await fetch('/api/priorities')
      console.log('Priorities response status:', response.status)
      if (response.ok) {
        const data = await response.json()
        console.log('Priorities data received:', data)
        setPriorities(data.priorities || [])
      } else if (response.status === 401) {
        console.log('User not authenticated, skipping priorities fetch')
      } else {
        const errorData = await response.json()
        console.error('Error fetching priorities:', errorData)
      }
    } catch (error) {
      console.error('Error fetching priorities:', error)
    }
  }

  const fetchUserTimezone = async () => {
    try {
      const response = await fetch('/api/user/timezone')
      if (response.ok) {
        const data = await response.json()
        setUserTimezone(data.timezone || 'America/New_York')
      }
    } catch (error) {
      console.error('Error fetching user timezone:', error)
    }
  }

  const fetchStrategicRecommendations = async () => {
    try {
      const cacheKey = user ? `ls-strategic-insight:${user.id}` : null
      if (cacheKey && typeof sessionStorage !== 'undefined') {
        const raw = sessionStorage.getItem(cacheKey)
        if (raw) {
          try {
            const { savedAt, recommendation } = JSON.parse(raw) as {
              savedAt: number
              recommendation: typeof strategicRecommendation
            }
            if (recommendation && Date.now() - savedAt < 4 * 60 * 60 * 1000) {
              setStrategicRecommendation(recommendation)
              return
            }
          } catch {
            sessionStorage.removeItem(cacheKey)
          }
        }
      }

      console.log('Fetching strategic recommendations...')
      setStrategicLoading(true)
      const response = await fetch('/api/ai/project-goal-alignment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Language': language,
        },
        body: JSON.stringify({ language }),
      })

      console.log('Strategic recommendations response status:', response.status)

      if (response.ok) {
        const data = await response.json()
        console.log('Strategic recommendations data:', data)
        if (data.assessment) {
          // Extract the most important recommendation from the assessment
          const assessment = data.assessment
          const topRecommendation = assessment.recommendations?.[0] || assessment.next_steps?.[0]

          console.log('Top recommendation:', topRecommendation)

          if (topRecommendation) {
            const recommendation = {
              recommendation:
                typeof topRecommendation === 'string'
                  ? topRecommendation
                  : topRecommendation.action || topRecommendation,
              focusArea:
                typeof topRecommendation === 'string'
                  ? 'General'
                  : topRecommendation.category || 'General',
              timestamp: new Date().toISOString(),
            }
            console.log('Setting strategic recommendation:', recommendation)
            setStrategicRecommendation(recommendation)
            if (cacheKey && typeof sessionStorage !== 'undefined') {
              sessionStorage.setItem(
                cacheKey,
                JSON.stringify({ savedAt: Date.now(), recommendation })
              )
            }
          }
        }
      } else if (response.status === 401) {
        console.log('User not authenticated, skipping strategic recommendations')
      } else {
        console.error('Strategic recommendations API failed:', response.status, response.statusText)
      }
    } catch (error) {
      console.error('Error fetching strategic recommendations:', error)
    } finally {
      setStrategicLoading(false)
    }
  }

  const updateUserTimezone = async (newTimezone: string) => {
    try {
      const response = await fetch('/api/user/timezone', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ timezone: newTimezone }),
      })

      if (response.ok) {
        setUserTimezone(newTimezone)
        // Refresh points data with new timezone
        await fetchDashboardData()
      } else {
        console.error('Failed to update timezone')
      }
    } catch (error) {
      console.error('Error updating timezone:', error)
    }
  }

  // Calculate progress metrics
  const totalTargetPoints = goals.reduce((sum, goal) => sum + (goal as any).target_points, 0)
  const totalCurrentPoints = goals.reduce(
    (sum, goal) => sum + ((goal as any).current_points || 0),
    0
  )
  const progressPercentage =
    totalTargetPoints > 0 ? Math.round((totalCurrentPoints / totalTargetPoints) * 100) : 0

  // Calculate progress metrics (projects only — high-level goals do not affect points)
  const categoryPoints = [...goals, ...tasks].reduce(
    (acc, item) => {
      const category = item.category
      if (!acc[category]) {
        acc[category] = { current: 0, target: 0 }
      }

      if ('current_points' in item) {
        // Dashboard project
        acc[category].current += item.current_points || 0
        acc[category].target += item.target_points
      } else if ('status' in item) {
        // This is a task
        if (item.status === 'completed') {
          acc[category].current += item.points_value
        }
        // Tasks don't have target points, so we don't add to target
      }

      return acc
    },
    {} as Record<string, { current: number; target: number }>
  )

  const completedTasksCount = allTasks.filter((t) => t.status === 'completed').length
  const totalTasks = allTasks.length

  // Calculate points-based completion rate
  const totalPoints = allTasks.reduce((sum, task) => sum + (task.points_value || 0), 0)
  const completedPoints = allTasks
    .filter((t) => t.status === 'completed')
    .reduce((sum, task) => sum + (task.points_value || 0), 0)

  const taskCompletionRate = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0

  const handleAddGoal = () => {
    void addGoalGuard.run(async () => {
      if (!newGoal.title.trim()) {
        alert('Please enter a project title')
        return
      }

      if (!newGoal.category) {
        alert('Please select a category')
        return
      }

      try {
        console.log('Creating project with data:', newGoal)
        const response = await fetch('/api/projects', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: newGoal.title,
            description: newGoal.description,
            category: newGoal.category,
            target_points: parseIntFromForm(newGoal.target_points, 10, { min: 1 }),
            target_money: 0,
            ...(newGoal.goal_id ? { goal_id: newGoal.goal_id } : {}),
            ...(newGoal.deadline ? { deadline: newGoal.deadline } : {}),
          }),
        })

        console.log('Project creation response status:', response.status)

        if (response.ok) {
          const data = await response.json()
          console.log('Project created successfully:', data)
          await fetchDashboardData() // Refresh data
          setNewGoal({
            title: '',
            description: '',
            category: 'other',
            target_points: '10',
            goal_id: '',
            deadline: '',
          })
          setShowAddGoal(false)
          alert('Project created successfully!')
        } else {
          const errorData = await response.json()
          console.error('Error creating project:', errorData)
          alert(`Failed to create project: ${errorData.error || 'Unknown error'}`)
        }
      } catch (error) {
        console.error('Error creating project:', error)
        alert('Failed to create project. Please try again.')
      }
    })
  }

  const handleAddTask = () => {
    void addTaskGuard.run(async () => {
      if (!newTask.title.trim()) {
        alert('Please enter a task title')
        return
      }

      if (!newTask.weekly_goal_id) {
        alert('Please select a project for this task')
        return
      }

      try {
        const response = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            weekly_goal_id: newTask.weekly_goal_id,
            title: newTask.title,
            description: newTask.description,
            category: newTask.category,
            points_value: parseIntFromForm(newTask.points_value, 5, { min: 1 }),
            money_value: 0,
            ...(newTask.due_date ? { due_date: newTask.due_date } : {}),
          }),
        })

        if (response.ok) {
          await fetchDashboardData() // Refresh data
          setNewTask({
            title: '',
            description: '',
            category: 'other',
            points_value: '5',
            weekly_goal_id: '',
            due_date: '',
          })
          setShowAddTask(false)
          alert('Task created successfully!')
        } else {
          const errorData = await response.json()
          alert(`Failed to create task: ${errorData.error || 'Unknown error'}`)
        }
      } catch (error) {
        console.error('Error creating task:', error)
        alert('Error creating task. Please try again.')
      }
    })
  }

  const toggleTask = async (taskId: string) => {
    try {
      const task = allTasks.find((t) => t.id === taskId)
      if (!task) return

      const newStatus = task.status === 'completed' ? 'pending' : 'completed'
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          newStatus === 'completed'
            ? { status: 'completed', completed_at: new Date().toISOString() }
            : { status: 'pending', completed_at: null }
        ),
      })

      if (response.ok) {
        // If task was completed, add points to the ledger
        if (newStatus === 'completed') {
          try {
            await fetch('/api/points/ledger', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                task_id: taskId,
                points: task.points_value,
                description: `Completed "${(task as any).title}"`,
              }),
            })
          } catch (pointsError) {
            console.error('Error adding points to ledger:', pointsError)
          }
        }

        if (newStatus === 'pending') {
          setShowCompleted(false)
        }

        await fetchDashboardData() // Refresh data
      }
    } catch (error) {
      console.error('Error updating task:', error)
    }
  }

  const deleteGoal = async (goalId: string) => {
    if (!confirm('Are you sure you want to delete this project?')) {
      return
    }

    try {
      const response = await fetch(`/api/projects/${goalId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })

      if (response.ok) {
        await fetchDashboardData() // Refresh data
        alert('Project deleted successfully!')
      } else {
        const errorData = await response.json()
        alert(`Failed to delete project: ${errorData.error || 'Unknown error'}`)
      }
    } catch (error) {
      console.error('Error deleting project:', error)
      alert(`Error deleting project: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const deleteHighLevelGoal = async (goalId: string) => {
    if (!confirm('Are you sure you want to delete this goal?')) {
      return
    }

    try {
      const response = await fetch(`/api/goals/${goalId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        await fetchDashboardData() // Refresh data
        alert('Goal deleted successfully!')
      } else {
        const errorData = await response.json()
        alert(`Failed to delete goal: ${errorData.error || 'Unknown error'}`)
      }
    } catch (error) {
      console.error('Error deleting goal:', error)
      alert(`Error deleting goal: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const convertGoalToTask = async (goal: Goal) => {
    try {
      console.log('Converting goal to task:', goal)

      // Create a task from the goal first
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: (goal as any).title,
          description: (goal as any).description || '',
          points_value: (goal as any).target_points,
          money_value: 0,
          // Don't set weekly_goal_id since we're converting the goal to a task
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Task creation error:', errorData)
        alert(`Failed to create task: ${errorData.error || 'Unknown error'}`)
        return // Don't delete the goal if task creation failed
      }

      const result = await response.json()
      console.log('Task created successfully:', result)

      // Only delete the original goal if task creation was successful
      const deleteResponse = await fetch(`/api/projects/${goal.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })

      if (!deleteResponse.ok) {
        console.warn('Failed to delete original goal, but task was created successfully')
      }

      // Refresh the data to show the changes
      await fetchDashboardData()
      console.log('Dashboard data refreshed')
    } catch (error) {
      console.error('Error converting goal to task:', error)
      alert(
        `Error converting goal to task: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  const convertTaskToGoal = async (task: Task) => {
    try {
      console.log('Converting task to goal:', task)

      // Use the current week or get the first available week
      let weekId = currentWeek?.id
      console.log('Current week ID:', weekId)

      if (!weekId) {
        console.log('No current week, fetching available weeks...')
        // Get the first available week
        const weekResponse = await fetch('/api/weeks')
        if (weekResponse.ok) {
          const weekData = await weekResponse.json()
          console.log('Available weeks:', weekData)
          if (weekData.weeks && weekData.weeks.length > 0) {
            weekId = weekData.weeks[0].id
            console.log('Using week ID:', weekId)
          }
        }
      }

      if (!weekId) {
        console.error('No week available')
        alert('No week available. Please create a week first.')
        return
      }

      const goalData = {
        title: (task as any).title,
        description: task.description || '',
        category: 'other', // Default category, will be sorted later with AI button
        target_points: task.points_value,
        target_money: 0,
        week_id: weekId,
      }

      console.log('Creating goal with data:', goalData)

      // Create a goal from the task
      const response = await fetch('/api/projects', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: (task as any).title,
          description: task.description || '',
          category: 'other', // Default category, will be sorted later with AI button
          target_points: task.points_value,
          target_money: 0,
        }),
      })

      console.log('Goal creation response status:', response.status)

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Goal creation error:', errorData)
        alert(`Failed to convert task to goal: ${errorData.error || 'Unknown error'}`)
        return
      }

      const result = await response.json()
      console.log('Goal created successfully:', result)

      // Delete the original task since we've converted it to a goal
      console.log('Deleting original task:', task.id)
      const deleteResponse = await fetch(`/api/tasks/${task.id}`, {
        method: 'DELETE',
      })

      if (!deleteResponse.ok) {
        console.warn('Failed to delete original task, but goal was created successfully')
      } else {
        console.log('Original task deleted successfully')
      }

      // Refresh the data to show the changes
      await fetchDashboardData()
      console.log('Dashboard data refreshed')
    } catch (error) {
      console.error('Error converting task to goal:', error)
      alert(
        `Error converting task to goal: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  const deleteTask = async (taskId: string) => {
    if (!confirm('Are you sure you want to delete this task?')) {
      return
    }

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        await fetchDashboardData() // Refresh data
        alert('Task deleted successfully!')
      } else {
        const errorData = await response.json()
        alert(`Failed to delete task: ${errorData.error || 'Unknown error'}`)
      }
    } catch (error) {
      console.error('Error deleting task:', error)
      alert(`Error deleting task: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const categorizeGoalsWithAI = async () => {
    try {
      setIsCategorizing(true)
      console.log('Starting AI categorization of goals...')

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000) // 30 second timeout

      const response = await fetch('/api/goals/categorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to categorize goals')
      }

      const result = await response.json()
      console.log('Categorization result:', result)

      // Refresh the dashboard data to show updated categories
      await fetchDashboardData()

      // Show success message
      alert(
        `AI Categorization Complete!\n\n${result.message}\n\nUpdated ${result.categorized} dashboard projects with new categories.`
      )
    } catch (error) {
      console.error('Error categorizing goals:', error)
      if (error instanceof Error && error.name === 'AbortError') {
        alert('Categorization timed out. Please try again.')
      } else {
        alert(
          `Error categorizing goals: ${error instanceof Error ? error.message : 'Unknown error'}`
        )
      }
    } finally {
      setIsCategorizing(false)
    }
  }

  // Handle slider change locally (no API call)
  const handleProgressChange = (goalId: string, progressPercentage: number) => {
    setLocalProgress((prev) => ({
      ...prev,
      [goalId]: progressPercentage,
    }))
  }

  const toggleHighLevelGoalComplete = async (goalId: string, markCompleted: boolean) => {
    try {
      const response = await fetch(`/api/goals/${goalId}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: markCompleted ? 'completed' : 'active' }),
      })

      if (response.ok) {
        await fetchHighLevelGoals()
      } else {
        const errorData = await response.json()
        alert(`Failed to update goal: ${errorData.error || 'Unknown error'}`)
      }
    } catch (error) {
      console.error('Error updating goal completion:', error)
      alert(`Error updating goal: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  // Handle slider release (projects only — goals use completion toggle, not points)
  const handleProgressCommit = async (projectId: string, progressPercentage: number) => {
    try {
      setUpdatingProgress(projectId)
      console.log(`Updating project ${projectId} progress to ${progressPercentage}%`)

      const response = await fetch(`/api/projects/${projectId}/progress`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          progress: progressPercentage,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Progress update failed:', errorData)
        throw new Error(errorData.error || 'Failed to update project progress')
      }

      const result = await response.json()
      console.log('Progress update result:', result)

      await fetchDashboardData()

      setLocalProgress((prev) => {
        const newState = { ...prev }
        delete newState[projectId]
        return newState
      })

      const pointsEarned = result.pointsEarned
      if (pointsEarned && pointsEarned !== 0) {
        if (pointsEarned > 0) {
          console.log(`Earned ${pointsEarned} points for project progress!`)
        } else {
          console.log(`Lost ${Math.abs(pointsEarned)} points due to progress reduction!`)
        }
      }
    } catch (error) {
      console.error('Error updating project progress:', error)
      alert(
        `Error updating project progress: ${error instanceof Error ? error.message : 'Unknown error'}`
      )

      setLocalProgress((prev) => {
        const newState = { ...prev }
        delete newState[projectId]
        return newState
      })
    } finally {
      setUpdatingProgress(null)
    }
  }

  const openEditGoal = (goal: Goal) => {
    setEditingGoal(goal)
    setEditProjectGoalId(goal.goal_id || '')
    setShowEditGoal(true)
  }

  const openEditTask = (task: Task) => {
    setEditingTask(task)
    setShowEditTask(true)
  }

  const openEditHighLevelGoal = (goal: Record<string, unknown>) => {
    setEditingGoal(goal as any)
    setShowEditHighLevelGoal(true)
  }

  const openEditPriority = (priority: Record<string, unknown>) => {
    setEditingPriority(priority)
    setShowEditPriority(true)
  }

  const updateGoal = async (updatedGoal: {
    title: string
    description?: string
    category: string
    target_points: number
    progress: number
    goal_id?: string | null
    deadline?: string | null
  }) => {
    if (!editingGoal) return

    void updateProjectGuard.run(async () => {
      try {
        const metadataPayload: Record<string, unknown> = {
          title: updatedGoal.title,
          description: updatedGoal.description,
          category: updatedGoal.category,
          target_points: updatedGoal.target_points,
        }

        if (updatedGoal.goal_id) {
          metadataPayload.goal_id = updatedGoal.goal_id
        } else {
          metadataPayload.goal_id = null
        }

        if (updatedGoal.deadline !== undefined) {
          metadataPayload.deadline = updatedGoal.deadline
        }

        const response = await fetch(`/api/projects/${editingGoal.id}`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(metadataPayload),
        })

        if (!response.ok) {
          throw new Error(await parseApiErrorResponse(response, 'Failed to update project'))
        }

        const currentProgress =
          editingGoal.target_points && editingGoal.target_points > 0
            ? Math.round(((editingGoal.current_points || 0) / editingGoal.target_points) * 100)
            : 0

        if (updatedGoal.progress !== currentProgress) {
          const progressResponse = await fetch(`/api/projects/${editingGoal.id}/progress`, {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              progress: updatedGoal.progress,
            }),
          })

          if (!progressResponse.ok) {
            throw new Error(
              await parseApiErrorResponse(progressResponse, 'Failed to update project progress')
            )
          }
        }

        setShowEditGoal(false)
        setEditingGoal(null)
        await fetchDashboardData()
      } catch (error) {
        console.error('Error updating project:', error)
        const message =
          error instanceof Error
            ? error.message
            : 'Could not reach the server. Check your connection and try again.'
        alert(`Error updating project: ${message}`)
      }
    })
  }

  const updateHighLevelGoal = async (updatedGoal: Record<string, unknown>) => {
    if (!editingGoal) return

    try {
      const response = await fetch(`/api/goals/${editingGoal.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedGoal),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update goal')
      }

      await fetchDashboardData()
      setShowEditHighLevelGoal(false)
      setEditingGoal(null)
    } catch (error) {
      console.error('Error updating goal:', error)
      alert(`Error updating goal: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const updateTask = async (updatedTask: Partial<Task>) => {
    if (!editingTask) return

    try {
      console.log('Updating task with data:', updatedTask)
      const response = await fetch(`/api/tasks/${editingTask.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedTask),
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Task update error:', errorData)
        throw new Error(errorData.error || 'Failed to update task')
      }

      await fetchDashboardData()
      setShowEditTask(false)
      setEditingTask(null)
    } catch (error) {
      console.error('Error updating task:', error)
      alert(`Error updating task: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const updatePriority = async (updatedPriority: Partial<Record<string, unknown>>) => {
    if (!editingPriority) return

    try {
      console.log('Updating priority with data:', updatedPriority)
      const response = await fetch(`/api/priorities/${(editingPriority as any).id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedPriority),
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Priority update error:', errorData)
        throw new Error(errorData.error || 'Failed to update priority')
      }

      await fetchPriorities()
      setShowEditPriority(false)
      setEditingPriority(null)
    } catch (error) {
      console.error('Error updating priority:', error)
      alert(`Error updating priority: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const reorderTasks = async (
    taskOrders: { id: string; sort_order: number; priority?: string }[]
  ) => {
    try {
      const response = await fetch('/api/tasks/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskOrders }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to reorder tasks')
      }

      // Refresh tasks to reflect new order
      await fetchDashboardData()
    } catch (error) {
      console.error('Error reordering tasks:', error)
      alert(`Error reordering tasks: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const reorderProjects = async (projectOrders: { id: string; project_sort_order: number }[]) => {
    try {
      const response = await fetch('/api/projects/reorder', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectOrders }),
      })
      if (!response.ok) {
        const errorData = await response.json()
        const msg = [errorData.error, errorData.details, errorData.hint].filter(Boolean).join(' — ')
        throw new Error(msg || 'Failed to reorder projects')
      }
      await fetchDashboardData()
    } catch (error) {
      console.error('Error reordering projects:', error)
      alert(
        `Error reordering projects: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  if (user && onboardingGate) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin h-12 w-12 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-gray-600">Preparing your dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <AppShell
      active="home"
      firstName={shellProfile?.firstName}
      avatarUrl={shellProfile?.avatarUrl}
      greeting={shellProfile?.greeting}
    >
      {/* Trial Status Banner */}
      {trialUser && <TrialStatusBanner email={trialUser.email} />}

      {showLifePlanWelcome && <NextStepWelcome onDismiss={() => setShowLifePlanWelcome(false)} />}

      <UpcomingTimeline />

      <TodayAtAGlance onProfile={setShellProfile} />

      {understanding && (
        <div className="container mx-auto px-6 mt-4">
          <UnderstandingMeter understanding={understanding} variant="compact" />
        </div>
      )}

      <div id="workspace" className="container mx-auto px-6 pb-24">
        <h2 className="mb-4 text-right text-2xl font-bold tracking-tight text-gold">
          {t('dashboard.myDashboard')}
        </h2>

        <div className="mb-8">
          <Leaderboard currentUserId={user?.id} />
        </div>

        {/* Main Stats Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {/* Daily Points Chart */}
          <div className="bg-white/70 backdrop-blur-sm border border-gray-200 rounded-lg shadow-lg">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-medium text-black">{t('radial.todayPoints')}</p>
                  <p className="text-2xl font-bold text-black">
                    {pointsData?.dailyPoints || 0}
                    {pointsLoading && <span className="text-sm text-blue-400 ml-2">⟳</span>}
                  </p>
                  <p className="text-sm text-black mt-1">
                    {t('radial.weeklyProgress')}: {pointsData?.weeklyPoints || 0}
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <BarChart3 className="h-8 w-8 text-blue-400" />
                  <button
                    onClick={() => {
                      setShowPointsDetails(true)
                      fetchPointsHistory()
                    }}
                    className="text-blue-500 hover:text-blue-700 text-sm"
                    title={t('points.viewDetailsSettings')}
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex justify-center">
                <div className="flex items-end space-x-1 h-12">
                  {pointsData?.dailyBreakdown?.map((day, index) => {
                    const maxPoints = Math.max(
                      ...(pointsData.dailyBreakdown?.map((d) => d.points) || [1])
                    )
                    const height = maxPoints > 0 ? (day.points / maxPoints) * 100 : 0
                    const isToday = isClient && day.dayName === currentDayName
                    return (
                      <div
                        key={index}
                        className={`rounded-t relative group ${isToday ? 'bg-blue-500' : 'bg-blue-400'}`}
                        style={{
                          width: '8px',
                          height: `${height}%`,
                          opacity: 0.7 + (index / 7) * 0.3,
                        }}
                        title={`${day.dayName}: ${day.points} points${isToday ? ' (Today)' : ''}`}
                      />
                    )
                  }) ||
                    [0, 0, 0, 0, 0, 0, 0].map((_, index) => (
                      <div
                        key={index}
                        className="bg-gray-300 rounded-t"
                        style={{
                          width: '8px',
                          height: '10%',
                          opacity: 0.3,
                        }}
                      />
                    ))}
                </div>
              </div>
              <div className="flex justify-between text-xs text-gray-500 mt-2">
                {pointsData?.dailyBreakdown?.map((day, index) => {
                  const isToday = isClient && day.dayName === currentDayName
                  return (
                    <span
                      key={index}
                      className={`text-center ${isToday ? 'font-bold text-blue-500' : ''}`}
                    >
                      {day.dayName}
                    </span>
                  )
                }) ||
                  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, index) => {
                    const dayKeys = [
                      'days.sun',
                      'days.mon',
                      'days.tue',
                      'days.wed',
                      'days.thu',
                      'days.fri',
                      'days.sat',
                    ] as const
                    const isToday = isClient && day === currentDayName
                    return (
                      <span
                        key={index}
                        className={`text-center ${isToday ? 'font-bold text-blue-500' : ''}`}
                      >
                        {t(dayKeys[index])}
                      </span>
                    )
                  })}
              </div>
              <div className="text-center mt-2">
                <p className="text-sm text-gray-600">
                  {t('radial.dailyWeeklyPoints', { timezone: userTimezone.split('/')[1] })}
                </p>
              </div>

              {/* Motivational Message */}
              {(() => {
                const dailyPoints = pointsData?.dailyPoints || 0
                let motivation
                if (dailyPoints >= 500) {
                  motivation = {
                    message: t('radial.motivational.incredible'),
                    emoji: '🚀',
                    color: 'text-blue-600 bg-blue-50 border-blue-200',
                  }
                } else if (dailyPoints >= 300) {
                  motivation = {
                    message: t('radial.motivational.excellent'),
                    emoji: '⚡',
                    color: 'text-blue-600 bg-blue-50 border-blue-200',
                  }
                } else if (dailyPoints >= 200) {
                  motivation = {
                    message: t('radial.motivational.great'),
                    emoji: '🎯',
                    color: 'text-blue-600 bg-blue-50 border-blue-200',
                  }
                } else if (dailyPoints >= 100) {
                  motivation = {
                    message: t('radial.motivational.goodStart'),
                    emoji: '⭐',
                    color: 'text-blue-600 bg-blue-50 border-blue-200',
                  }
                } else if (dailyPoints > 0) {
                  motivation = {
                    message: t('radial.motivational.started'),
                    emoji: '💫',
                    color: 'text-blue-600 bg-blue-50 border-blue-200',
                  }
                } else {
                  motivation = {
                    message: t('ai.readyToMakeTodayCount'),
                    emoji: '',
                    color: 'text-gray-600 bg-gray-50 border-gray-200',
                  }
                }

                return (
                  <div className={`mt-4 p-3 rounded-lg border ${motivation.color}`}>
                    <div className="flex items-center space-x-2">
                      {motivation.emoji && <span className="text-lg">{motivation.emoji}</span>}
                      <p className="text-sm font-medium">{motivation.message}</p>
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>

          {/* Combined Project Progress & Recommendations */}
          <div className="bg-white/70 backdrop-blur-sm border border-gray-200 rounded-lg shadow-lg">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-black">{t('radial.weeklyProgress')}</p>
                    <WeeklyTrophyStar />
                  </div>
                  <p className="text-2xl font-bold text-black">
                    {totalCurrentPoints}/{totalTargetPoints}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProgressReportModal(true)}
                    className="text-blue-500 hover:text-blue-700"
                    title={t('report.generateProgressReport')}
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <CheckCircle className="h-8 w-8 text-blue-400" />
                </div>
              </div>
              <div className="flex justify-center mb-4">
                <ProgressRing percentage={progressPercentage} size={100} color="#60A5FA" />
              </div>

              {/* Strategic Recommendations */}
              <div className="mt-4 pt-4 border-t border-gray-200">
                <div className="flex items-center space-x-2 mb-3">
                  <Lightbulb className="h-4 w-4 text-blue-400" />
                  <h4 className="text-sm font-semibold text-black">
                    {t('radial.strategicInsights')}
                  </h4>
                </div>
                {strategicLoading ? (
                  <div className="text-center py-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-400 mx-auto"></div>
                    <p className="text-xs text-gray-500 mt-1">{t('common.analyzing')}</p>
                  </div>
                ) : strategicRecommendation ? (
                  <div className="bg-gradient-to-r from-blue-50 to-blue-50 rounded-lg p-3 border border-blue-200">
                    <div className="flex items-start space-x-2">
                      <div className="bg-blue-400 rounded-full p-1 flex-shrink-0">
                        <TrendingUp className="h-3 w-3 text-white" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-1">
                          <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                            {strategicRecommendation.focusArea}
                          </span>
                        </div>
                        <p className="text-xs text-black leading-relaxed">
                          {strategicRecommendation.recommendation}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-2">
                    <Lightbulb className="h-4 w-4 text-gray-400 mx-auto mb-1" />
                    <p className="text-xs text-gray-500">{t('ai.noInsightsAvailable')}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Task Completion */}
          <div className="bg-white/70 backdrop-blur-sm border border-gray-200 rounded-lg shadow-lg">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-medium text-black">{t('section.tasks')}</p>
                  <p className="text-2xl font-bold text-black">
                    {completedTasksCount}/{totalTasks}
                  </p>
                </div>
                <CheckCircle className="h-8 w-8 text-blue-400" />
              </div>
              <div className="flex justify-center">
                <ProgressRing percentage={taskCompletionRate} size={80} color="#60A5FA" />
              </div>

              {/* Task Advisor */}
              <TaskAdvisor goals={goals as any} />
            </div>
          </div>

          {/* Visibility Switcher */}
          <div className="bg-white/70 backdrop-blur-sm border border-gray-200 rounded-lg shadow-lg">
            <div className="p-6">
              {/* Header with View Stacks, Language Toggle, and Eye Icon */}
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-medium text-black">
                    {t('common.view')} {t('common.stacks')}
                  </p>
                </div>
                <div className="flex items-center space-x-3">
                  <ThemeToggle />
                  <LanguageToggle />
                  <Eye className="h-6 w-6 text-blue-400" />
                </div>
              </div>

              <div className="space-y-2">
                {Object.entries(sectionVisibility).map(([section, isVisible]) => (
                  <button
                    key={section}
                    onClick={() =>
                      toggleSectionVisibility(section as keyof typeof sectionVisibility)
                    }
                    className={`w-full flex items-center justify-between p-2 rounded-lg text-xs transition-colors ${
                      isVisible
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-gray-50 text-gray-500 border border-gray-200'
                    }`}
                  >
                    <span className="capitalize">
                      {section === 'priorities' && t('section.priorities')}
                      {section === 'goals' && t('section.goals')}
                      {section === 'projects' && t('section.projects')}
                      {section === 'tasks' && t('section.tasks')}
                      {section === 'habits' && t('section.habits')}
                      {section === 'education' && t('section.education')}
                      {section === 'accomplishments' && t('section.recentAccomplishments')}
                      {section === 'categories' && t('section.categoryProgress')}
                    </span>
                    {isVisible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Vision statement (from Dream Catcher; editable & AI-updatable) */}
        <VisionSection />

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          {/* Main Content - Left Column */}
          <div className="xl:col-span-2 space-y-6">
            {/* Priorities Section - TOP */}
            {sectionVisibility.priorities && (
              <CascadingSection
                title={t('section.priorities')}
                icon={<Brain className="h-6 w-6 text-gold" />}
                isExpanded={expandedSections.priorities}
                onToggle={() => toggleSectionExpansion('priorities')}
                t={t}
              >
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-4">{t('priorities.title')}</p>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => setShowConversationalPriorityInput(true)}
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-black hover:bg-gray-800 text-white h-10 px-4 py-2"
                    >
                      <Brain className="h-4 w-4" />
                      {t('priorities.aiRecommend')}
                    </button>
                    <button
                      onClick={() => setShowManualPriorityForm(true)}
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-10 px-4 py-2"
                    >
                      <Plus className="h-4 w-4" />
                      {t('priorities.addPriority')}
                    </button>
                    <button
                      onClick={() => setShowDeletedPriorities(true)}
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-10 px-4 py-2"
                    >
                      <Trash2 className="h-4 w-4" />
                      {t('empty.viewDeleted')}
                    </button>
                  </div>
                </div>

                <div>
                  {priorities.length === 0 ? (
                    <div className="text-center py-8">
                      <Target className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-gray-900 mb-2">
                        {t('empty.noPriorities')}
                      </h3>
                      <button
                        onClick={() => setShowConversationalPriorityInput(true)}
                        className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-lg font-medium transition-colors"
                      >
                        <Brain className="h-4 w-4 inline mr-2" />
                        {t('empty.generateAI')}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {priorities.map((priority, index) => (
                        <div
                          key={(priority as any).id}
                          className={`flex items-start space-x-3 p-4 rounded-lg border transition-all ${
                            priority.is_completed
                              ? 'bg-green-50 border-green-200'
                              : 'bg-white border-gray-200 hover:border-blue-200'
                          }`}
                        >
                          <button
                            onClick={async () => {
                              try {
                                const response = await fetch(
                                  `/api/priorities/${(priority as any).id}`,
                                  {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      is_completed: !priority.is_completed,
                                    }),
                                  }
                                )
                                if (response.ok) {
                                  await fetchPriorities(true) // Skip sync to avoid duplicates
                                  // Refresh goals and tasks to update category progress
                                  await fetchHighLevelGoals()
                                }
                              } catch (error) {
                                console.error('Error updating priority:', error)
                              }
                            }}
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0 mt-0.5 ${
                              priority.is_completed
                                ? 'bg-green-500 border-green-500'
                                : 'border-gray-300 hover:border-blue-400'
                            }`}
                          >
                            {(priority as any).is_completed && (
                              <CheckCircle className="h-3 w-3 text-white" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-2 space-y-1 sm:space-y-0 mb-2">
                              <h4
                                className={`font-medium text-left ${
                                  priority.is_completed
                                    ? 'line-through text-gray-500'
                                    : 'text-gray-900'
                                }`}
                              >
                                {(priority as any).title}
                              </h4>
                              <div className="flex items-center space-x-2">
                                <span
                                  className={`text-xs px-2 py-1 rounded ${
                                    priority.priority_type === 'ai_recommended'
                                      ? 'bg-gray-100 text-gray-800'
                                      : priority.priority_type === 'fire_auto'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-gray-100 text-gray-800'
                                  }`}
                                >
                                  {priority.priority_type === 'ai_recommended'
                                    ? 'AI'
                                    : priority.priority_type === 'fire_auto'
                                      ? 'FIRE'
                                      : 'Manual'}
                                </span>
                                <span className="text-xs text-gray-500">
                                  Score: {(priority as any).priority_score}
                                </span>
                              </div>
                            </div>
                            <p className="text-sm text-gray-600 text-left leading-relaxed">
                              {(priority as any).description}
                            </p>
                          </div>

                          <div className="flex items-start space-x-1 flex-shrink-0">
                            <button
                              onClick={() => openEditPriority(priority)}
                              className="text-gray-400 hover:text-gray-600"
                              title="Edit Priority"
                            >
                              <Settings className="h-4 w-4" />
                            </button>
                            <button
                              onClick={async () => {
                                if (confirm('Are you sure you want to delete this priority?')) {
                                  try {
                                    console.log(
                                      'Attempting to delete priority:',
                                      (priority as any).id
                                    )
                                    const response = await fetch(
                                      `/api/priorities/${(priority as any).id}`,
                                      {
                                        method: 'DELETE',
                                      }
                                    )
                                    console.log('Delete response status:', response.status)
                                    if (response.ok) {
                                      console.log('Priority deleted successfully, refreshing list')
                                      await fetchPriorities()
                                    } else {
                                      const errorData = await response.json()
                                      console.error('Delete error response:', errorData)
                                      alert(
                                        `Failed to delete priority: ${errorData.error || 'Unknown error'}`
                                      )
                                    }
                                  } catch (error) {
                                    console.error('Error deleting priority:', error)
                                    alert(
                                      `Error deleting priority: ${error instanceof Error ? error.message : 'Unknown error'}`
                                    )
                                  }
                                }
                              }}
                              className="text-gray-400 hover:text-red-600"
                              title="Delete Priority"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CascadingSection>
            )}

            {/* Goals Section - SECOND */}
            {sectionVisibility.goals && (
              <CascadingSection
                title={t('section.goals')}
                icon={<Target className="h-6 w-6 text-red-500" />}
                isExpanded={expandedSections.goals}
                onToggle={() => toggleSectionExpansion('goals')}
                t={t}
              >
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-4">{t('goals.title')}</p>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setShowCompletedGoals(!showCompletedGoals)}
                      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 h-10 px-4 py-2 ${
                        showCompletedGoals
                          ? 'bg-green-600 text-white hover:bg-green-700'
                          : 'border border-gray-300 bg-gray-50 hover:bg-gray-100 text-gray-700'
                      }`}
                    >
                      <History className="h-4 w-4 mr-2" />
                      {showCompletedGoals ? t('common.active') : t('goals.completed')}
                    </button>
                    {!showCompletedGoals && (
                      <button
                        onClick={() => setShowAddHighLevelGoal(true)}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-10 px-4 py-2"
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        {t('actions.addGoal')}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {loading ? (
                      <div className="col-span-2 text-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-500 mx-auto"></div>
                        <p className="text-gray-600 mt-2">Loading goals...</p>
                      </div>
                    ) : showCompletedGoals ? (
                      // Show completed goals
                      completedGoals.length === 0 ? (
                        <div className="col-span-2 text-center py-8">
                          <History className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                          <p className="text-gray-600">
                            No completed goals yet. Complete a goal to see it here!
                          </p>
                        </div>
                      ) : (
                        completedGoals.map((goal) => (
                          <div
                            key={(goal as any).id}
                            className="bg-green-50 rounded-xl p-6 border border-green-200 hover:shadow-md transition-all duration-200"
                          >
                            <div className="flex items-start gap-3 mb-4">
                              <button
                                type="button"
                                onClick={() => toggleHighLevelGoalComplete((goal as any).id, false)}
                                className="w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 bg-green-500 border-green-500"
                                title="Mark as active"
                              >
                                <CheckCircle className="h-3 w-3 text-white" />
                              </button>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <h3 className="font-semibold text-gray-900 mb-2">
                                      {(goal as any).title}
                                    </h3>
                                    <ExpandableDescription
                                      description={(goal as any).description}
                                      expanded={expandedDescriptions[(goal as any).id]}
                                      onToggleExpand={() =>
                                        setExpandedDescriptions((prev) => ({
                                          ...prev,
                                          [(goal as any).id]: !prev[(goal as any).id],
                                        }))
                                      }
                                      viewDetailsLabel={t('projects.viewDetails')}
                                      className="mb-2"
                                    />
                                    <div className="flex items-center space-x-2 text-xs text-gray-500">
                                      <span className="bg-green-100 text-green-800 px-2 py-1 rounded">
                                        {(goal as any).goal_type}
                                      </span>
                                      <span>
                                        {t('goals.priority')}: {(goal as any).priority_level}/5
                                      </span>
                                    </div>
                                  </div>
                                  <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 border-green-200 text-green-700 shrink-0">
                                    Completed
                                  </span>
                                </div>
                              </div>
                            </div>

                            {(goal as any).target_value && (
                              <div className="mb-3">
                                <div className="space-y-2">
                                  <div className="flex justify-between text-sm mb-1">
                                    <span>Progress</span>
                                    <span>100%</span>
                                  </div>
                                  <div className="w-full bg-gray-200 rounded-full h-2">
                                    <div
                                      className="bg-green-500 h-2 rounded-full"
                                      style={{ width: '100%' }}
                                    ></div>
                                  </div>
                                  <div className="flex items-center justify-between text-xs text-gray-500">
                                    <span>
                                      {(goal as any).target_value} {(goal as any).target_unit || ''}
                                    </span>
                                    <span>Achieved</span>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="text-xs text-gray-500">
                              {(goal as any).target_date &&
                                `Target: ${new Date((goal as any).target_date).toLocaleDateString()}`}
                            </div>
                          </div>
                        ))
                      )
                    ) : (
                      <>
                        {/* Budget Goal Recommendations */}
                        {budgetGoalRecommendations.length > 0 && !showCompletedGoals && (
                          <div className="col-span-2 mb-4">
                            <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                              <div className="flex items-center mb-3">
                                <Star className="h-5 w-5 text-gold mr-2 shrink-0" />
                                <h4 className="font-semibold text-gray-900">
                                  Recommended Goals from Budget Master
                                </h4>
                              </div>
                              <div className="space-y-3">
                                {budgetGoalRecommendations.map((rec: any) => (
                                  <div
                                    key={rec.id}
                                    className="bg-white rounded-lg border border-purple-200 p-4 flex items-start justify-between"
                                  >
                                    <div className="flex-1">
                                      <div className="flex items-center space-x-2 mb-1">
                                        <h5 className="font-semibold text-gray-900">{rec.title}</h5>
                                        <span
                                          className={`px-2 py-1 text-xs rounded-full ${
                                            rec.goal_category === 'income'
                                              ? 'bg-green-100 text-green-800'
                                              : 'bg-red-100 text-red-800'
                                          }`}
                                        >
                                          {rec.goal_category === 'income'
                                            ? 'Income Goal'
                                            : 'Budget Reduction'}
                                        </span>
                                      </div>
                                      {rec.description && (
                                        <p className="text-sm text-gray-600 mb-2">
                                          {rec.description}
                                        </p>
                                      )}
                                      <div className="flex items-center space-x-4 text-xs text-gray-500">
                                        <span className="bg-gray-100 text-gray-800 px-2 py-1 rounded">
                                          {rec.goal_type}
                                        </span>
                                        {rec.target_value && (
                                          <span>
                                            {t('goals.target')}:{' '}
                                            {rec.target_unit === 'dollars' ? '$' : ''}
                                            {rec.target_value.toLocaleString()}
                                            {rec.target_unit !== 'dollars' && ` ${rec.target_unit}`}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="ml-3 flex shrink-0 items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDismissBudgetGoalRecommendation(rec.id)
                                        }
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-600 hover:border-gray-400 hover:bg-gray-100 transition-colors touch-manipulation"
                                        title="Remove suggestion"
                                        aria-label="Remove suggestion"
                                      >
                                        <X className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAddBudgetGoalToDashboard(rec.id)}
                                        className="px-4 py-2 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 transition-colors touch-manipulation"
                                      >
                                        Add to Goals
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Active Goals */}
                        {highLevelGoals.length === 0 ? (
                          <div className="col-span-2 text-center py-8">
                            <Target className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                            <h3 className="text-lg font-medium text-gray-900 mb-2">
                              {t('goals.noGoals')}
                            </h3>
                            <p className="text-gray-600 mb-4">{t('goals.noGoals')}</p>
                            <button
                              onClick={() => setShowAddHighLevelGoal(true)}
                              className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-lg font-medium transition-colors"
                            >
                              {t('goals.addGoal')}
                            </button>
                          </div>
                        ) : (
                          highLevelGoals.map((goal) => (
                            <div
                              key={(goal as any).id}
                              className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
                            >
                              <div className="flex items-start gap-3 mb-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleHighLevelGoalComplete((goal as any).id, true)
                                  }
                                  className="w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 border-gray-300 hover:border-green-400"
                                  title="Mark goal complete"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <h3 className="font-semibold text-gray-900 mb-1">
                                        {(goal as any).title}
                                      </h3>
                                      <ExpandableDescription
                                        description={(goal as any).description}
                                        expanded={expandedDescriptions[(goal as any).id]}
                                        onToggleExpand={() =>
                                          setExpandedDescriptions((prev) => ({
                                            ...prev,
                                            [(goal as any).id]: !prev[(goal as any).id],
                                          }))
                                        }
                                        viewDetailsLabel={t('projects.viewDetails')}
                                        className="mb-2"
                                      />
                                      <div className="flex items-center space-x-2 text-xs text-gray-500">
                                        <span className="bg-gray-100 text-gray-800 px-2 py-1 rounded">
                                          {(goal as any).goal_type}
                                        </span>
                                        <span>
                                          {t('goals.priority')}: {(goal as any).priority_level}/5
                                        </span>
                                      </div>
                                    </div>
                                    <div className="flex space-x-1 shrink-0">
                                      <button
                                        onClick={() => openEditHighLevelGoal(goal)}
                                        className="text-gray-400 hover:text-gray-600"
                                        title="Edit Goal"
                                      >
                                        <Settings className="h-4 w-4" />
                                      </button>
                                      <button
                                        onClick={() => deleteHighLevelGoal((goal as any).id)}
                                        className="text-gray-400 hover:text-red-600"
                                        title="Delete Goal"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>

                                  {(goal as any).target_value || (goal as any).current_value ? (
                                    <p className="text-xs text-gray-500 mt-2">
                                      {t('goals.current')}: {(goal as any).current_value ?? 0}
                                      {(goal as any).target_value
                                        ? ` · ${t('goals.target')}: ${(goal as any).target_value} ${
                                            (goal as any).target_unit || ''
                                          }`.trimEnd()
                                        : ''}
                                    </p>
                                  ) : null}

                                  <div className="text-xs text-gray-500 mt-2">
                                    {(goal as any).target_date &&
                                      `Due: ${new Date((goal as any).target_date).toLocaleDateString()}`}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </>
                    )}
                  </div>
                </div>
              </CascadingSection>
            )}

            {/* Projects Section - THIRD */}
            {sectionVisibility.projects && (
              <CascadingSection
                title={t('section.projects')}
                icon={<Target className="h-6 w-6 text-blue-500" />}
                isExpanded={expandedSections.projects}
                onToggle={() => toggleSectionExpansion('projects')}
                t={t}
              >
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-4">{t('projects.title')}</p>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setShowCompleted(!showCompleted)}
                      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 h-10 px-4 py-2 ${
                        showCompleted
                          ? 'bg-green-600 text-white hover:bg-green-700'
                          : 'border border-gray-300 bg-gray-50 hover:bg-gray-100 text-gray-700'
                      }`}
                    >
                      <History className="h-4 w-4 mr-2" />
                      {showCompleted ? t('common.active') : t('projects.completed')}
                    </button>
                    {!showCompleted && (
                      <button
                        onClick={() => setShowAddGoal(true)}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 text-white hover:bg-gray-800 h-10 px-4 py-2 bg-black"
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        {t('projects.addProject')}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {!loading && projectsFetchError && (
                      <div
                        className="col-span-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                        role="alert"
                      >
                        <p className="font-medium">Projects could not be loaded</p>
                        <p className="mt-1 text-amber-900">{projectsFetchError}</p>
                        <p className="mt-2 text-xs text-amber-800">
                          If this persists, open{' '}
                          <code className="rounded bg-amber-100 px-1">/api/projects?debug=1</code>{' '}
                          (while signed in) and compare{' '}
                          <code className="rounded bg-amber-100 px-1">user_id</code> to{' '}
                          <code className="rounded bg-amber-100 px-1">projects.user_id</code> in
                          Supabase.
                        </p>
                      </div>
                    )}
                    {loading ? (
                      <div className="col-span-2 text-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                        <p className="text-gray-600 mt-2">Loading projects...</p>
                      </div>
                    ) : showCompleted ? (
                      // Show completed projects
                      completedProjects.length === 0 ? (
                        <div className="col-span-2 text-center py-8">
                          <History className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                          <p className="text-gray-600">
                            No completed projects yet. Complete a project to see it here!
                          </p>
                        </div>
                      ) : (
                        completedProjects.map((goal) => {
                          const baseProgress =
                            (goal as any).target_points && (goal as any).target_points > 0
                              ? Math.round(
                                  (((goal as any).current_points || 0) /
                                    (goal as any).target_points) *
                                    100
                                )
                              : 100 // Completed projects show 100%
                          const goalProgress = baseProgress
                          const categoryColors = {
                            quick_money: '#DC2626',
                            save_money: '#059669',
                            health: '#F59E0B',
                            network_expansion: '#C4A035',
                            business_growth: '#10B981',
                            fires: '#EF4444',
                            good_living: '#C4A035',
                            big_vision: '#111111',
                            job: '#3B82F6',
                            organization: '#6B7280',
                            tech_issues: '#F97316',
                            business_launch: '#059669',
                            future_planning: '#0EA5E9',
                            innovation: '#C4A035',
                            other: '#6B7280',
                          }
                          return (
                            <div
                              key={goal.id}
                              className="project-card w-full min-w-0 rounded-xl border border-green-200 bg-green-50 p-4 transition-all duration-200 hover:shadow-md sm:p-6"
                            >
                              <ProjectCardContent
                                category={(goal as any).category}
                                title={(goal as any).title}
                                description={(goal as any).description || 'No description'}
                                expanded={expandedDescriptions[goal.id]}
                                onToggleExpand={() =>
                                  setExpandedDescriptions((prev) => ({
                                    ...prev,
                                    [goal.id]: !prev[goal.id],
                                  }))
                                }
                                viewDetailsLabel={t('projects.viewDetails')}
                                badges={
                                  <>
                                    <span className="project-category-badge inline-flex items-center rounded-full border border-green-200 px-2.5 py-0.5 text-xs font-semibold capitalize text-green-700">
                                      {(goal as any).category}
                                    </span>
                                    <span className="project-goal-badge inline-flex items-center rounded-full border border-green-200 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                                      Completed
                                    </span>
                                  </>
                                }
                              />
                              <div className="space-y-3">
                                <div>
                                  <div className="flex justify-between text-sm mb-1">
                                    <span>Progress</span>
                                    <span>100%</span>
                                  </div>
                                  <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-white/15">
                                    <div
                                      className="project-progress-fill bg-green-500 h-2 rounded-full"
                                      style={{ width: '100%' }}
                                    ></div>
                                  </div>
                                </div>
                                <div className="text-sm text-gray-600">
                                  Completed on:{' '}
                                  {new Date(
                                    (goal as any).updated_at || (goal as any).created_at
                                  ).toLocaleDateString()}
                                </div>
                              </div>
                            </div>
                          )
                        })
                      )
                    ) : // Show active projects
                    goals.length === 0 ? (
                      <div className="col-span-2 text-center py-8">
                        <Target className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <p className="text-gray-600">
                          No active projects yet. Create your first project to get started!
                        </p>
                      </div>
                    ) : (
                      <div className="col-span-1 w-full min-w-0 lg:col-span-2">
                        <DraggableProjectsGrid
                          projects={goals}
                          onReorder={reorderProjects}
                          renderProject={(goal, { dragHandle }) => {
                            const baseProgress =
                              (goal as any).target_points && (goal as any).target_points > 0
                                ? Math.round(
                                    (((goal as any).current_points || 0) /
                                      (goal as any).target_points) *
                                      100
                                  )
                                : 0
                            const goalProgress =
                              localProgress[goal.id] !== undefined
                                ? localProgress[goal.id]
                                : baseProgress
                            const linkedGoalTitle = resolveLinkedGoalTitle(
                              (goal as Goal).goal_id,
                              highLevelGoals,
                              completedGoals
                            )
                            const categoryColors = {
                              quick_money: '#DC2626',
                              save_money: '#059669',
                              health: '#F59E0B',
                              network_expansion: '#C4A035',
                              business_growth: '#10B981',
                              fires: '#EF4444',
                              good_living: '#C4A035',
                              big_vision: '#111111',
                              job: '#3B82F6',
                              organization: '#6B7280',
                              tech_issues: '#F97316',
                              business_launch: '#059669',
                              future_planning: '#0EA5E9',
                              innovation: '#C4A035',
                              other: '#6B7280',
                            }
                            return (
                              <div className="project-card w-full min-w-0 rounded-xl border border-gray-200 bg-white/50 p-4 transition-all duration-200 hover:shadow-md sm:p-6">
                                <ProjectCardContent
                                  category={(goal as any).category}
                                  title={(goal as any).title}
                                  description={(goal as any).description || 'No description'}
                                  dragHandle={dragHandle}
                                  expanded={expandedDescriptions[goal.id]}
                                  onToggleExpand={() =>
                                    setExpandedDescriptions((prev) => ({
                                      ...prev,
                                      [goal.id]: !prev[goal.id],
                                    }))
                                  }
                                  viewDetailsLabel={t('projects.viewDetails')}
                                  trailingActions={
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => convertGoalToTask(goal)}
                                        className="project-complete-btn text-green-500 hover:text-green-700 touch-manipulation"
                                        title="Convert to Task"
                                      >
                                        <CheckCircle className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => deleteGoal(goal.id)}
                                        className="project-delete-btn text-red-500 hover:text-red-700 touch-manipulation"
                                        title="Delete Goal"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </>
                                  }
                                  badges={
                                    <>
                                      <span className="project-category-badge inline-flex items-center rounded-full border border-blue-200 px-2.5 py-0.5 text-xs font-semibold capitalize text-blue-700">
                                        {(goal as any).category}
                                      </span>
                                      {linkedGoalTitle ? (
                                        <span
                                          className="project-linked-goal-badge inline-flex max-w-full items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800"
                                          title={`Linked goal: ${linkedGoalTitle}`}
                                        >
                                          <span className="truncate">🎯 {linkedGoalTitle}</span>
                                        </span>
                                      ) : null}
                                      {toDateInputValue((goal as Goal).deadline) ? (
                                        <span className="project-milestone-badge inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-800">
                                          🚩 Milestone {formatCompactDate((goal as Goal).deadline!)}
                                        </span>
                                      ) : null}
                                    </>
                                  }
                                />

                                <div className="space-y-4">
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-gray-600">
                                      {(goal as any).current_points || 0}/
                                      {(goal as any).target_points || 0} points
                                    </span>
                                    <div className="flex items-center space-x-2">
                                      <span className="font-medium text-gray-900">
                                        {goalProgress}%
                                      </span>
                                      {updatingProgress === goal.id && (
                                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Interactive Progress Slider */}
                                  <div className="space-y-2 project-progress-slider">
                                    <div className="flex items-center justify-between text-xs text-gray-500">
                                      <span>Progress</span>
                                      <span>{goalProgress}%</span>
                                    </div>
                                    <Slider
                                      value={goalProgress}
                                      onChange={(value) => handleProgressChange(goal.id, value)}
                                      onValueCommit={(value) =>
                                        handleProgressCommit(goal.id, value)
                                      }
                                      min={0}
                                      max={100}
                                      step={1}
                                      className="w-full"
                                      disabled={updatingProgress === goal.id}
                                    />
                                    <div className="flex items-center justify-between text-xs text-gray-500">
                                      <span>
                                        {localProgress[goal.id] !== undefined
                                          ? `${localProgress[goal.id]}%`
                                          : `${goalProgress}%`}
                                      </span>
                                      <span>100%</span>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <span className="text-xs text-gray-500">
                                      {((goal as any).target_points || 0) -
                                        ((goal as any).current_points || 0)}{' '}
                                      {t('projects.pointsRemaining')}
                                    </span>
                                    <button
                                      onClick={() => openEditGoal(goal)}
                                      className="project-view-details inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 hover:bg-gray-100 hover:text-gray-900 h-9 rounded-md px-3 text-xs dark:text-white"
                                    >
                                      {t('projects.viewDetails')}{' '}
                                      <ChevronRight className="h-3 w-3 ml-1" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </CascadingSection>
            )}

            {/* Tasks Section */}
            {sectionVisibility.tasks && (
              <CascadingSection
                id="tasks"
                title={t('section.tasks')}
                icon={<CheckCircle className="h-6 w-6 text-green-500" />}
                isExpanded={expandedSections.tasks}
                onToggle={() => toggleSectionExpansion('tasks')}
                t={t}
              >
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-4">{t('tasks.title')}</p>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setShowCompleted(!showCompleted)}
                      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 h-10 px-4 py-2 ${
                        showCompleted
                          ? 'bg-green-600 text-white hover:bg-green-700'
                          : 'border border-gray-300 bg-gray-50 hover:bg-gray-100 text-gray-700'
                      }`}
                    >
                      <History className="h-4 w-4 mr-2" />
                      {showCompleted ? t('common.active') : t('tasks.completed')}
                    </button>
                    {!showCompleted && (
                      <button
                        onClick={() => setShowAddTask(true)}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-10 px-4 py-2"
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        {t('tasks.addTask')}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="space-y-3">
                    {loading ? (
                      <div className="text-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                        <p className="text-gray-600 mt-2">Loading tasks...</p>
                      </div>
                    ) : showCompleted ? (
                      // Show completed tasks
                      completedTasks.length === 0 ? (
                        <div className="text-center py-8">
                          <History className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                          <p className="text-gray-600">
                            No completed tasks yet. Complete a task to see it here!
                          </p>
                        </div>
                      ) : (
                        completedTasks.map((task) => (
                          <div
                            key={task.id}
                            className="task-card rounded-lg border border-green-200 bg-green-50 p-4 transition-all duration-200"
                          >
                            <div className="flex items-start gap-3">
                              <div className="mt-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => toggleTask(task.id)}
                                  className="task-checkbox flex h-5 w-5 items-center justify-center rounded-full border-2 border-green-500 bg-green-500 transition-colors hover:bg-green-600 hover:border-green-600"
                                  title="Move back to tasks"
                                  aria-label={`Mark "${task.title}" as not completed`}
                                >
                                  <CheckCircle className="h-3 w-3 text-white" />
                                </button>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="task-card-title min-w-0 flex-1 break-words font-medium text-gray-900 line-through">
                                    {task.title}
                                  </h3>
                                  <span className="task-points-badge inline-flex shrink-0 items-center rounded-full border border-green-200 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                                    Completed
                                  </span>
                                </div>
                                {task.description && (
                                  <p className="task-card-description mt-1 w-full break-words text-sm text-gray-600 line-through">
                                    {task.description}
                                  </p>
                                )}
                                <div className="flex items-center justify-between mt-2">
                                  <div className="flex items-center space-x-4 text-sm text-gray-500">
                                    <span>+{(task as any).points_value || 0} pts</span>
                                    <span>${(task as any).money_value || 0}</span>
                                  </div>
                                  <span className="text-xs text-gray-500">
                                    Completed:{' '}
                                    {new Date(
                                      (task as any).updated_at || (task as any).created_at
                                    ).toLocaleDateString()}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))
                      )
                    ) : // Show active tasks
                    tasks.length === 0 ? (
                      <div className="text-center py-8">
                        <CheckCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <p className="text-gray-600">{t('tasks.noTasks')}</p>
                      </div>
                    ) : (
                      <DraggableTasks
                        tasks={tasks}
                        onReorder={reorderTasks}
                        onToggleTask={toggleTask}
                        onEditTask={openEditTask}
                        onConvertToGoal={convertTaskToGoal}
                        onDeleteTask={deleteTask}
                      />
                    )}
                  </div>
                </div>
              </CascadingSection>
            )}
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6">
            {/* AI Assistant */}
            <div className="bg-gradient-to-br from-gray-50 to-gray-100 border border-gray-200 rounded-lg shadow-lg">
              <div className="p-6 pb-4">
                <h2 className="font-semibold tracking-tight flex items-center text-xl">
                  <Brain className="h-6 w-6 mr-2 text-gold" />
                  {t('aiAdvisor.title')}
                </h2>
                <p className="text-sm text-gray-600">{t('aiAdvisor.description')}</p>
              </div>
              <div className="p-6 pt-0">
                <div className="space-y-4">
                  <div className="bg-white/70 rounded-lg p-4 border border-gray-200">
                    <div className="flex items-center space-x-3 mb-3">
                      <div className="w-8 h-8 rounded-full bg-black flex items-center justify-center">
                        <Brain className="h-4 w-4 text-white" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{t('aiAdvisor.ready')}</p>
                        <p className="text-xs text-gray-600">{t('aiAdvisor.prompt')}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => openLifestacksAdvisor({ startListening: false })}
                      className="w-full bg-black hover:bg-gray-800 text-white font-medium py-2 px-4 rounded-md transition-all duration-200"
                    >
                      <MessageSquare className="h-4 w-4 mr-2 inline" />
                      {t('aiAdvisor.startChat')}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Accomplishments */}
            {sectionVisibility.accomplishments && (
              <CascadingSection
                title={t('section.recentAccomplishments')}
                icon={<Trophy className="h-6 w-6 text-orange-500" />}
                isExpanded={expandedSections.accomplishments}
                onToggle={() => toggleSectionExpansion('accomplishments')}
                t={t}
              >
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-4">{t('accomplishments.description')}</p>
                  <button
                    onClick={() => setShowAccomplishmentsHistory(true)}
                    className="accomplishments-view-all text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    {t('common.view')} {t('common.all')}
                  </button>
                </div>

                <div>
                  <div className="space-y-4">
                    {accomplishments.length === 0 ? (
                      <div className="text-center py-6">
                        <Activity className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <p className="text-gray-600 text-sm">No accomplishments yet</p>
                        <p className="text-gray-500 text-xs mt-1">
                          Complete projects or tasks to see your progress here
                        </p>
                      </div>
                    ) : (
                      accomplishments.map((accomplishment) => {
                        const ac = accomplishment as {
                          type: string
                          details?: {
                            project?: { title?: string; category?: string }
                            goal?: { title?: string; category?: string }
                            task?: { title?: string }
                          }
                        }
                        const proj = ac.details?.project ?? ac.details?.goal
                        const isProjectProgress =
                          ac.type === 'project_progress' || ac.type === 'goal_progress'
                        const isTaskCompletion = ac.type === 'task_completion'

                        const getIcon = () => {
                          if (isProjectProgress) {
                            const category = proj?.category
                            return category === 'quick_money'
                              ? '⚡'
                              : category === 'save_money'
                                ? '💳'
                                : category === 'health'
                                  ? '💪'
                                  : category === 'network_expansion'
                                    ? '🤝'
                                    : category === 'business_growth'
                                      ? '📈'
                                      : category === 'fires'
                                        ? '🔥'
                                        : category === 'good_living'
                                          ? '🌟'
                                          : category === 'big_vision'
                                            ? '🎯'
                                            : category === 'job'
                                              ? '💼'
                                              : category === 'organization'
                                                ? '📁'
                                                : category === 'tech_issues'
                                                  ? '🔧'
                                                  : category === 'business_launch'
                                                    ? '🚀'
                                                    : category === 'future_planning'
                                                      ? '🗺️'
                                                      : category === 'innovation'
                                                        ? '💡'
                                                        : '📋'
                          } else if (isTaskCompletion) {
                            return '✅'
                          }
                          return '⭐'
                        }

                        const getTitle = () => {
                          if (isProjectProgress) {
                            return `Progress on "${proj?.title}"`
                          } else if (isTaskCompletion) {
                            return `Completed "${(accomplishment as any).details.task?.title}"`
                          }
                          return accomplishment.description
                        }

                        const getTimeAgo = (dateString: string) => {
                          const now = new Date()
                          const date = new Date(dateString)
                          const diffInMinutes = Math.floor(
                            (now.getTime() - date.getTime()) / (1000 * 60)
                          )

                          if (diffInMinutes < 1) return 'Just now'
                          if (diffInMinutes < 60) return `${diffInMinutes}m ago`
                          if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`
                          return `${Math.floor(diffInMinutes / 1440)}d ago`
                        }

                        return (
                          <div
                            key={(accomplishment as any).id}
                            className="accomplishment-card flex items-center space-x-3 rounded-lg border border-gray-200 bg-white/50 p-3 transition-colors hover:bg-white/70"
                          >
                            <span className="text-lg">{getIcon()}</span>
                            <div className="min-w-0 flex-1">
                              <p className="accomplishment-title truncate text-sm font-medium text-gray-900">
                                {getTitle() as any}
                              </p>
                              <p className="accomplishment-time text-xs text-gray-600">
                                {getTimeAgo((accomplishment as any).created_at)}
                              </p>
                            </div>
                            <span className="accomplishment-points inline-flex items-center rounded-full border bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2">
                              <Star className="mr-1 h-3 w-3" />+{(accomplishment as any).points}
                            </span>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </CascadingSection>
            )}

            {/* Daily Habits Section */}
            {sectionVisibility.habits && (
              <CascadingSection
                title={t('section.habits')}
                icon={<Target className="h-6 w-6 text-[#16a34a]" />}
                isExpanded={expandedSections.habits}
                onToggle={() => toggleSectionExpansion('habits')}
                t={t}
              >
                <HabitsSection />
              </CascadingSection>
            )}

            {/* Category Breakdown */}
            {sectionVisibility.categories && (
              <CascadingSection
                title={t('section.categoryProgress')}
                icon={<PieChart className="h-6 w-6 text-gold" />}
                isExpanded={expandedSections.categories}
                onToggle={() => toggleSectionExpansion('categories')}
                t={t}
              >
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-4">{t('categoryProgress.title')}</p>
                  <button
                    onClick={() => setShowAddCategory(true)}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-gray-300 bg-white hover:bg-gray-50 h-10 px-4 py-2"
                  >
                    <Plus className="h-4 w-4" />
                    {t('common.add')} {t('categoryProgress.category')}
                  </button>
                </div>
                <div>
                  <div className="space-y-3">
                    {(() => {
                      // Check if there are any user-created categories or projects/tasks with categories
                      const hasUserCategories = dashboardCategories.length > 0
                      const hasUsedCategories = [...goals, ...tasks].some((item) => item.category)

                      if (!hasUserCategories && !hasUsedCategories) {
                        return (
                          <div className="text-center py-4">
                            <p className="text-gray-500 text-sm">{t('empty.noCategories')}</p>
                          </div>
                        )
                      }

                      // Mapping function to convert database format to display names
                      const dbFormatToDisplayName = (dbFormat: string): string => {
                        const mapping: Record<string, string> = {
                          quick_money: '⚡ Quick Money',
                          save_money: '💳 Save Money',
                          health: '💪 Health',
                          network_expansion: '🤝 Network Expansion',
                          business_growth: '📈 Business Growth',
                          fires: '🔥 Fires',
                          good_living: '🌟 Good Living',
                          big_vision: '🎯 Big Vision',
                          job: '💼 Job',
                          organization: '📁 Organization',
                          tech_issues: '🔧 Tech Issues',
                          business_launch: '🚀 Business Launch',
                          future_planning: '🗺️ Future Planning',
                          innovation: '💡 Innovation',
                          productivity: '📊 Productivity',
                          learning: '🎓 Learning',
                          financial: '💰 Financial',
                          personal: '👤 Personal',
                          other: '📋 Other',
                        }
                        return (
                          mapping[dbFormat] ||
                          dbFormat.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())
                        )
                      }

                      // Get all unique categories from projects and tasks
                      const allUsedCategories = new Set<string>()
                      ;[...goals, ...tasks].forEach((item) => {
                        if (item.category) {
                          allUsedCategories.add(item.category)
                        }
                      })

                      // Also include all user-created categories (even if not used yet)
                      dashboardCategories.forEach((category) => {
                        const dbFormat = category.name.toLowerCase().replace(/\s+/g, '_')
                        allUsedCategories.add(dbFormat)
                      })

                      // Create category objects for all categories
                      const categoriesToShow = Array.from(allUsedCategories).map(
                        (dbCategoryName) => {
                          // Check if this is a user-created category
                          const userCreatedCategory = dashboardCategories.find(
                            (cat) => cat.name.toLowerCase().replace(/\s+/g, '_') === dbCategoryName
                          )

                          if (userCreatedCategory) {
                            // Use user-created category data
                            return {
                              id: userCreatedCategory.id,
                              name: userCreatedCategory.name,
                              description: userCreatedCategory.description,
                              color: userCreatedCategory.color,
                              icon_name: userCreatedCategory.icon_name,
                              isUserCreated: true,
                            }
                          } else {
                            // Use hardcoded category
                            return {
                              id: `hardcoded_${dbCategoryName}`,
                              name: dbFormatToDisplayName(dbCategoryName),
                              description: undefined,
                              color: '#3B82F6',
                              icon_name: undefined,
                              isUserCreated: false,
                            }
                          }
                        }
                      )

                      // Calculate points for each category
                      const allCategoryPoints = categoriesToShow.map((category) => {
                        const dbCategoryName = category.isUserCreated
                          ? category.name.toLowerCase().replace(/\s+/g, '_')
                          : Object.keys({
                              quick_money: '⚡ Quick Money',
                              save_money: '💳 Save Money',
                              health: '💪 Health',
                              network_expansion: '🤝 Network Expansion',
                              business_growth: '📈 Business Growth',
                              fires: '🔥 Fires',
                              good_living: '🌟 Good Living',
                              big_vision: '🎯 Big Vision',
                              job: '💼 Job',
                              organization: '📁 Organization',
                              tech_issues: '🔧 Tech Issues',
                              business_launch: '🚀 Business Launch',
                              future_planning: '🗺️ Future Planning',
                              innovation: '💡 Innovation',
                              other: '📋 Other',
                            }).find((key) => dbFormatToDisplayName(key) === category.name) || ''

                        const categoryPoints = [...goals, ...tasks].reduce(
                          (acc, item) => {
                            if (item.category === dbCategoryName) {
                              if ('current_points' in item) {
                                acc.current += item.current_points || 0
                                acc.target += item.target_points || 0
                              } else if ('points_value' in item) {
                                const pointsValue = item.points_value || 0
                                if ('status' in item && item.status === 'completed') {
                                  acc.current += pointsValue
                                }
                                acc.target += pointsValue
                              }
                            }
                            return acc
                          },
                          { current: 0, target: 0 }
                        )
                        return { category, categoryPoints }
                      })

                      // Find the maximum current points across all categories
                      const maxCategoryPoints = Math.max(
                        ...allCategoryPoints.map(({ categoryPoints }) => categoryPoints.current),
                        1 // Minimum of 1 to prevent division by zero
                      )

                      return allCategoryPoints.map(({ category, categoryPoints }) => (
                        <CategoryItem
                          key={category.id}
                          category={category}
                          categoryPoints={categoryPoints}
                          maxCategoryPoints={maxCategoryPoints}
                          onDelete={category.isUserCreated ? deleteCategory : undefined}
                          onUpdate={category.isUserCreated ? updateCategory : undefined}
                        />
                      ))
                    })()}
                  </div>
                </div>
              </CascadingSection>
            )}

            {/* Education Section */}
            {sectionVisibility.education && (
              <CascadingSection
                title={t('section.education')}
                icon={<GraduationCap className="h-6 w-6 text-yellow-500" />}
                isExpanded={expandedSections.education}
                onToggle={() => toggleSectionExpansion('education')}
                t={t}
              >
                <EducationSection />
              </CascadingSection>
            )}
          </div>
        </div>
      </div>

      {/* Add Category Modal */}
      {showAddCategory && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add New Category</h3>
              <button
                onClick={() => {
                  setShowAddCategory(false)
                  setNewCategoryName('')
                }}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      addCategory()
                    }
                  }}
                  placeholder="e.g., Health, Business, Personal"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  autoFocus
                />
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={addCategory}
                  disabled={!newCategoryName.trim()}
                  className="flex-1 bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t('common.add')} {t('categoryProgress.category')}
                </button>
                <button
                  onClick={() => {
                    setShowAddCategory(false)
                    setNewCategoryName('')
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-md font-medium hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Goal Modal */}
      {showAddGoal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add New Project</h3>
              <button
                onClick={() => setShowAddGoal(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newGoal.title}
                  onChange={(e) => setNewGoal({ ...newGoal, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter project title (required)"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description <span className="text-gray-400 text-xs">(optional)</span>
                </label>
                <textarea
                  value={newGoal.description}
                  onChange={(e) => setNewGoal({ ...newGoal, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter project description (optional)"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category <span className="text-red-500">*</span>
                </label>
                {dashboardCategories.length === 0 ? (
                  <div className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-500 text-sm">
                    No categories available. Add categories first.
                  </div>
                ) : (
                  <select
                    value={newGoal.category}
                    onChange={(e) => setNewGoal({ ...newGoal, category: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select a category (required)</option>
                    {(() => {
                      // Create a map of existing categories to avoid duplicates
                      const existingCategories = new Set()

                      // Default categories that should always be available
                      const defaultCategories = [
                        { value: 'quick_money', label: 'Quick Money' },
                        { value: 'save_money', label: 'Save Money' },
                        { value: 'health', label: 'Health' },
                        { value: 'network_expansion', label: 'Network Expansion' },
                        { value: 'business_growth', label: 'Business Growth' },
                        { value: 'fires', label: 'Fires' },
                        { value: 'good_living', label: 'Good Living' },
                        { value: 'big_vision', label: 'Big Vision' },
                        { value: 'job', label: 'Job' },
                        { value: 'organization', label: 'Organization' },
                        { value: 'tech_issues', label: 'Tech Issues' },
                        { value: 'business_launch', label: 'Business Launch' },
                        { value: 'future_planning', label: 'Future Planning' },
                        { value: 'innovation', label: 'Innovation' },
                        { value: 'productivity', label: 'Productivity' },
                        { value: 'learning', label: 'Learning' },
                        { value: 'financial', label: 'Financial' },
                        { value: 'personal', label: 'Personal' },
                        { value: 'other', label: 'Other' },
                      ]

                      const allCategories: Array<{
                        value: string
                        label: string
                        isUserCreated: boolean
                      }> = []

                      // Add user-created categories first
                      dashboardCategories.forEach((category) => {
                        const dbFormat = category.name.toLowerCase().replace(/\s+/g, '_')
                        allCategories.push({
                          value: dbFormat,
                          label: category.name,
                          isUserCreated: true,
                        })
                        existingCategories.add(dbFormat)
                      })

                      // Add default categories that aren't already included
                      defaultCategories.forEach((category) => {
                        if (!existingCategories.has(category.value)) {
                          allCategories.push({
                            ...category,
                            isUserCreated: false,
                          })
                        }
                      })

                      // Sort categories: user-created first, then default categories
                      allCategories.sort((a, b) => {
                        if (a.isUserCreated && !b.isUserCreated) return -1
                        if (!a.isUserCreated && b.isUserCreated) return 1
                        return a.label.localeCompare(b.label)
                      })

                      return allCategories.map((category) => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))
                    })()}
                  </select>
                )}
              </div>
              <ProjectGoalLinkSelect
                value={newGoal.goal_id}
                onChange={(goal_id) => setNewGoal({ ...newGoal, goal_id })}
                goals={buildLinkableGoals(highLevelGoals, completedGoals)}
              />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Points <span className="text-gray-400 text-xs">(optional)</span>
                </label>
                <input
                  type="number"
                  value={newGoal.target_points}
                  onChange={(e) => setNewGoal({ ...newGoal, target_points: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="1"
                  placeholder="Default: 10 points"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Milestone date <span className="text-gray-400 text-xs">(optional)</span>
                </label>
                <input
                  type="date"
                  value={newGoal.deadline}
                  onChange={(e) => setNewGoal({ ...newGoal, deadline: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={handleAddGoal}
                  disabled={addGoalGuard.isRunning}
                  className="flex-1 bg-black text-white py-2 px-4 rounded-md hover:bg-gray-800 transition-colors touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {addGoalGuard.isRunning ? 'Adding…' : t('projects.addProject')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddGoal(false)}
                  disabled={addGoalGuard.isRunning}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors touch-manipulation disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Task Modal */}
      {showAddTask && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add New Task</h3>
              <button
                onClick={() => setShowAddTask(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                handleAddTask()
              }}
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter task title"
                  disabled={addTaskGuard.isRunning}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={newTask.description}
                  onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter task description"
                  rows={3}
                  disabled={addTaskGuard.isRunning}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  value={newTask.category}
                  onChange={(e) => setNewTask({ ...newTask, category: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={addTaskGuard.isRunning}
                >
                  <option value="quick_money">⚡ Quick Money</option>
                  <option value="save_money">💳 Save Money</option>
                  <option value="health">💪 Health</option>
                  <option value="network_expansion">🤝 Network Expansion</option>
                  <option value="business_growth">📈 Business Growth</option>
                  <option value="fires">🔥 Fires</option>
                  <option value="good_living">🌟 Good Living</option>
                  <option value="big_vision">🎯 Big Vision</option>
                  <option value="job">💼 Job</option>
                  <option value="organization">📁 Organization</option>
                  <option value="tech_issues">🔧 Tech Issues</option>
                  <option value="business_launch">🚀 Business Launch</option>
                  <option value="future_planning">🗺️ Future Planning</option>
                  <option value="innovation">💡 Innovation</option>
                  <option value="productivity">🚀 Productivity</option>
                  <option value="learning">📚 Learning</option>
                  <option value="financial">💰 Financial</option>
                  <option value="personal">👤 Personal</option>
                  <option value="other">📋 Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project <span className="text-red-500">*</span>
                </label>
                <select
                  value={newTask.weekly_goal_id}
                  onChange={(e) => setNewTask({ ...newTask, weekly_goal_id: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                  disabled={addTaskGuard.isRunning}
                >
                  <option value="">Select a project (required)</option>
                  {goals.map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {(goal as any).title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Points</label>
                <input
                  type="number"
                  value={newTask.points_value}
                  onChange={(e) => setNewTask({ ...newTask, points_value: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="1"
                  disabled={addTaskGuard.isRunning}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Due date <span className="text-gray-400 text-xs">(optional)</span>
                </label>
                <input
                  type="date"
                  value={newTask.due_date}
                  onChange={(e) => setNewTask({ ...newTask, due_date: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={addTaskGuard.isRunning}
                />
              </div>
              <div className="flex space-x-3">
                <button
                  type="submit"
                  disabled={addTaskGuard.isRunning}
                  className="flex-1 bg-black text-white py-2 px-4 rounded-md hover:bg-gray-800 transition-colors touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {addTaskGuard.isRunning ? 'Adding…' : 'Add Task'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddTask(false)}
                  disabled={addTaskGuard.isRunning}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors touch-manipulation disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add High-Level Goal Modal */}
      {showAddHighLevelGoal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add New Goal</h3>
              <button
                onClick={() => setShowAddHighLevelGoal(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  id="add-goal-title"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter goal title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  id="add-goal-description"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter goal description"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Goal Type</label>
                <select
                  id="add-goal-type"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-goal-current-value"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('goals.current')}
                  </label>
                  <input
                    type="number"
                    id="add-goal-current-value"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="0"
                    min="0"
                    step="any"
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-goal-target-value"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('goals.target')}
                  </label>
                  <input
                    type="number"
                    id="add-goal-target-value"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter target"
                    min="0"
                    step="any"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Target Unit</label>
                <input
                  type="text"
                  id="add-goal-target-unit"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., points, dollars, hours"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('goals.priorityLevel')}
                </label>
                <input
                  type="number"
                  id="add-goal-priority"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="3"
                  min="1"
                  max="5"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={async () => {
                    const title = (document.getElementById('add-goal-title') as HTMLInputElement)
                      ?.value
                    const description = (
                      document.getElementById('add-goal-description') as HTMLTextAreaElement
                    )?.value
                    const goal_type = (
                      document.getElementById('add-goal-type') as HTMLSelectElement
                    )?.value
                    const target_value = parseFloat(
                      (document.getElementById('add-goal-target-value') as HTMLInputElement)
                        ?.value || '0'
                    )
                    const current_value = parseFloat(
                      (document.getElementById('add-goal-current-value') as HTMLInputElement)
                        ?.value || '0'
                    )
                    const target_unit = (
                      document.getElementById('add-goal-target-unit') as HTMLInputElement
                    )?.value
                    const priority_level = parseInt(
                      (document.getElementById('add-goal-priority') as HTMLInputElement)?.value ||
                        '3'
                    )

                    if (title?.trim()) {
                      try {
                        const response = await fetch('/api/goals', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            title,
                            description,
                            goal_type,
                            target_value: Number.isFinite(target_value) ? target_value : 0,
                            current_value: Number.isFinite(current_value) ? current_value : 0,
                            target_unit,
                            priority_level,
                          }),
                        })

                        if (response.ok) {
                          await fetchDashboardData()
                          setShowAddHighLevelGoal(false)
                          // Clear form
                          ;(document.getElementById('add-goal-title') as HTMLInputElement).value =
                            ''
                          ;(
                            document.getElementById('add-goal-description') as HTMLTextAreaElement
                          ).value = ''
                          ;(
                            document.getElementById('add-goal-current-value') as HTMLInputElement
                          ).value = ''
                          ;(
                            document.getElementById('add-goal-target-value') as HTMLInputElement
                          ).value = ''
                          ;(
                            document.getElementById('add-goal-target-unit') as HTMLInputElement
                          ).value = ''
                          ;(
                            document.getElementById('add-goal-priority') as HTMLInputElement
                          ).value = '3'
                        } else {
                          const errorData = await response.json()
                          alert(`Failed to create goal: ${errorData.error || 'Unknown error'}`)
                        }
                      } catch (error) {
                        console.error('Error creating goal:', error)
                        alert(
                          `Error creating goal: ${error instanceof Error ? error.message : 'Unknown error'}`
                        )
                      }
                    }
                  }}
                  className="flex-1 bg-black text-white py-2 px-4 rounded-md hover:bg-gray-800 transition-colors"
                >
                  {t('actions.addGoal')}
                </button>
                <button
                  onClick={() => setShowAddHighLevelGoal(false)}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit High-Level Goal Modal */}
      {showEditHighLevelGoal && editingGoal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Goal</h3>
              <button
                onClick={() => setShowEditHighLevelGoal(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  id="edit-high-level-goal-title"
                  defaultValue={editingGoal.title}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  id="edit-high-level-goal-description"
                  defaultValue={editingGoal.description || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Goal Type</label>
                <select
                  id="edit-high-level-goal-type"
                  defaultValue={(editingGoal as any).goal_type}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-high-level-goal-current-value"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('goals.current')}
                  </label>
                  <input
                    type="number"
                    id="edit-high-level-goal-current-value"
                    defaultValue={(editingGoal as any).current_value ?? ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    min="0"
                    step="any"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-high-level-goal-target-value"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('goals.target')}
                  </label>
                  <input
                    type="number"
                    id="edit-high-level-goal-target-value"
                    defaultValue={(editingGoal as any).target_value || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    min="0"
                    step="any"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Target Unit</label>
                <input
                  type="text"
                  id="edit-high-level-goal-target-unit"
                  defaultValue={(editingGoal as any).target_unit || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('goals.priorityLevel')}
                </label>
                <input
                  type="number"
                  id="edit-high-level-goal-priority"
                  defaultValue={(editingGoal as any).priority_level || 3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="1"
                  max="5"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => {
                    const title = (
                      document.getElementById('edit-high-level-goal-title') as HTMLInputElement
                    )?.value
                    const description = (
                      document.getElementById(
                        'edit-high-level-goal-description'
                      ) as HTMLTextAreaElement
                    )?.value
                    const goal_type = (
                      document.getElementById('edit-high-level-goal-type') as HTMLSelectElement
                    )?.value
                    const target_value = parseFloat(
                      (
                        document.getElementById(
                          'edit-high-level-goal-target-value'
                        ) as HTMLInputElement
                      )?.value || '0'
                    )
                    const target_unit = (
                      document.getElementById(
                        'edit-high-level-goal-target-unit'
                      ) as HTMLInputElement
                    )?.value
                    const current_value = parseFloat(
                      (
                        document.getElementById(
                          'edit-high-level-goal-current-value'
                        ) as HTMLInputElement
                      )?.value || '0'
                    )
                    const priority_level = parseInt(
                      (document.getElementById('edit-high-level-goal-priority') as HTMLInputElement)
                        ?.value || '3'
                    )

                    updateHighLevelGoal({
                      title,
                      description,
                      goal_type,
                      target_value,
                      target_unit,
                      current_value,
                      priority_level,
                    })
                  }}
                  className="flex-1 bg-black text-white py-2 px-4 rounded-md hover:bg-gray-800 transition-colors"
                >
                  Update Goal
                </button>
                <button
                  onClick={() => setShowEditHighLevelGoal(false)}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Goal Modal */}
      {showEditGoal && editingGoal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Project</h3>
              <button
                onClick={() => setShowEditGoal(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  defaultValue={editingGoal.title}
                  id="edit-goal-title"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter project title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  defaultValue={editingGoal.description || ''}
                  id="edit-goal-description"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter project description"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  defaultValue={editingGoal.category}
                  id="edit-goal-category"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a category (required)</option>
                  {(() => {
                    const existingCategories = new Set()
                    const defaultCategories = [
                      { value: 'quick_money', label: '⚡ Quick Money' },
                      { value: 'save_money', label: '💳 Save Money' },
                      { value: 'health', label: '💪 Health' },
                      { value: 'network_expansion', label: '🤝 Network Expansion' },
                      { value: 'business_growth', label: '📈 Business Growth' },
                      { value: 'fires', label: '🔥 Fires' },
                      { value: 'good_living', label: '🌟 Good Living' },
                      { value: 'big_vision', label: '🎯 Big Vision' },
                      { value: 'job', label: '💼 Job' },
                      { value: 'organization', label: '📁 Organization' },
                      { value: 'tech_issues', label: '🔧 Tech Issues' },
                      { value: 'business_launch', label: '🚀 Business Launch' },
                      { value: 'future_planning', label: '🗺️ Future Planning' },
                      { value: 'innovation', label: '💡 Innovation' },
                      { value: 'other', label: '📋 Other' },
                    ]

                    const allCategories: Array<{
                      value: string
                      label: string
                      isUserCreated: boolean
                    }> = []

                    // Add user-created categories first
                    dashboardCategories.forEach((category) => {
                      const dbFormat = category.name.toLowerCase().replace(/\s+/g, '_')
                      allCategories.push({
                        value: dbFormat,
                        label: category.name,
                        isUserCreated: true,
                      })
                      existingCategories.add(dbFormat)
                    })

                    // Add default categories that aren't already included
                    defaultCategories.forEach((category) => {
                      if (!existingCategories.has(category.value)) {
                        allCategories.push({
                          ...category,
                          isUserCreated: false,
                        })
                      }
                    })

                    // Sort categories: user-created first, then default categories
                    allCategories.sort((a, b) => {
                      if (a.isUserCreated && !b.isUserCreated) return -1
                      if (!a.isUserCreated && b.isUserCreated) return 1
                      return a.label.localeCompare(b.label)
                    })

                    if (
                      editingGoal.category &&
                      !allCategories.some((category) => category.value === editingGoal.category)
                    ) {
                      allCategories.unshift({
                        value: editingGoal.category,
                        label: editingGoal.category.replace(/_/g, ' '),
                        isUserCreated: true,
                      })
                    }

                    return allCategories.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))
                  })()}
                </select>
              </div>
              <ProjectGoalLinkSelect
                id="edit-goal-goal-link"
                value={editProjectGoalId}
                onChange={setEditProjectGoalId}
                goals={buildLinkableGoals(highLevelGoals, completedGoals, editingGoal.goal_id)}
              />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Points
                </label>
                <input
                  type="number"
                  defaultValue={editingGoal.target_points}
                  id="edit-goal-target-points"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Milestone date <span className="text-gray-400 text-xs">(optional)</span>
                </label>
                <input
                  type="date"
                  defaultValue={toDateInputValue(editingGoal.deadline)}
                  id="edit-goal-deadline"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Current Progress (%)
                </label>
                <input
                  type="number"
                  defaultValue={
                    editingGoal.target_points && editingGoal.target_points > 0
                      ? Math.round(
                          ((editingGoal.current_points || 0) / editingGoal.target_points) * 100
                        )
                      : 0
                  }
                  id="edit-goal-progress"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="0"
                  max="100"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => {
                    const title = (
                      document.getElementById('edit-goal-title') as HTMLInputElement
                    )?.value?.trim()
                    const description = (
                      document.getElementById('edit-goal-description') as HTMLTextAreaElement
                    )?.value
                    const category =
                      (document.getElementById('edit-goal-category') as HTMLSelectElement)?.value ||
                      editingGoal.category
                    const target_points = parseIntFromForm(
                      (document.getElementById('edit-goal-target-points') as HTMLInputElement)
                        ?.value || '',
                      editingGoal.target_points || 10,
                      { min: 1 }
                    )
                    const progress = parseIntFromForm(
                      (document.getElementById('edit-goal-progress') as HTMLInputElement)?.value ||
                        '',
                      0,
                      { min: 0, max: 100 }
                    )
                    const deadlineRaw = (
                      document.getElementById('edit-goal-deadline') as HTMLInputElement
                    )?.value?.trim()

                    if (!title) {
                      alert('Please enter a project title')
                      return
                    }

                    if (!category) {
                      alert('Please select a category')
                      return
                    }

                    updateGoal({
                      title,
                      description,
                      category,
                      target_points,
                      progress,
                      goal_id: editProjectGoalId || null,
                      deadline: deadlineRaw ? deadlineRaw : null,
                    })
                  }}
                  disabled={updateProjectGuard.isRunning}
                  className="flex-1 bg-black text-white py-2 px-4 rounded-md hover:bg-gray-800 transition-colors disabled:opacity-60"
                >
                  {updateProjectGuard.isRunning ? 'Updating…' : 'Update Project'}
                </button>
                <button
                  onClick={() => setShowEditGoal(false)}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Task Modal */}
      {showEditTask && editingTask && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Task</h3>
              <button
                onClick={() => setShowEditTask(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  defaultValue={editingTask.title}
                  id="edit-task-title"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter task title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  defaultValue={editingTask.description || ''}
                  id="edit-task-description"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter task description"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  defaultValue={editingTask.category || 'other'}
                  id="edit-task-category"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="quick_money">⚡ Quick Money</option>
                  <option value="save_money">💳 Save Money</option>
                  <option value="health">💪 Health</option>
                  <option value="network_expansion">🤝 Network Expansion</option>
                  <option value="business_growth">📈 Business Growth</option>
                  <option value="fires">🔥 Fires</option>
                  <option value="good_living">🌟 Good Living</option>
                  <option value="big_vision">🎯 Big Vision</option>
                  <option value="job">💼 Job</option>
                  <option value="organization">📁 Organization</option>
                  <option value="tech_issues">🔧 Tech Issues</option>
                  <option value="business_launch">🚀 Business Launch</option>
                  <option value="future_planning">🗺️ Future Planning</option>
                  <option value="innovation">💡 Innovation</option>
                  <option value="productivity">🚀 Productivity</option>
                  <option value="learning">📚 Learning</option>
                  <option value="financial">💰 Financial</option>
                  <option value="personal">👤 Personal</option>
                  <option value="other">📋 Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project (Optional)
                </label>
                <select
                  defaultValue={editingTask.weekly_goal_id}
                  id="edit-task-goal"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a project</option>
                  {goals.map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {(goal as any).title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Points</label>
                <input
                  type="number"
                  defaultValue={editingTask.points_value}
                  id="edit-task-points"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  defaultValue={editingTask.status}
                  id="edit-task-status"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Due date <span className="text-gray-400 text-xs">(optional)</span>
                </label>
                <input
                  type="date"
                  defaultValue={toDateInputValue(editingTask.due_date)}
                  id="edit-task-due-date"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => {
                    const title = (document.getElementById('edit-task-title') as HTMLInputElement)
                      ?.value
                    const description = (
                      document.getElementById('edit-task-description') as HTMLTextAreaElement
                    )?.value
                    const category =
                      (document.getElementById('edit-task-category') as HTMLSelectElement)?.value ||
                      'other'
                    const weekly_goal_id =
                      (document.getElementById('edit-task-goal') as HTMLSelectElement)?.value ||
                      undefined
                    const points_value = parseInt(
                      (document.getElementById('edit-task-points') as HTMLInputElement)?.value ||
                        '0'
                    )
                    const status = (
                      document.getElementById('edit-task-status') as HTMLSelectElement
                    )?.value as 'pending' | 'in_progress' | 'completed'
                    const due_date_raw = (
                      document.getElementById('edit-task-due-date') as HTMLInputElement
                    )?.value?.trim()

                    updateTask({
                      title,
                      description,
                      category,
                      weekly_goal_id: weekly_goal_id || undefined,
                      points_value,
                      status,
                      due_date: due_date_raw ? due_date_raw : null,
                    })
                  }}
                  className="flex-1 bg-black text-white py-2 px-4 rounded-md hover:bg-gray-800 transition-colors"
                >
                  Update Task
                </button>
                <button
                  onClick={() => setShowEditTask(false)}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Priority Modal */}
      {showEditPriority && editingPriority && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Priority</h3>
              <button
                onClick={() => setShowEditPriority(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const title = (document.getElementById('edit-priority-title') as HTMLInputElement)
                  ?.value
                const description = (
                  document.getElementById('edit-priority-description') as HTMLTextAreaElement
                )?.value
                const priority_score = parseInt(
                  (document.getElementById('edit-priority-score') as HTMLInputElement)?.value ||
                    '70'
                )

                updatePriority({
                  title,
                  description,
                  priority_score,
                })
              }}
            >
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="edit-priority-title"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Title
                  </label>
                  <input
                    type="text"
                    id="edit-priority-title"
                    defaultValue={(editingPriority as any).title || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-priority-description"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-priority-description"
                    defaultValue={(editingPriority as any).description || ''}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-priority-score"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    {t('goals.priorityScore')}
                  </label>
                  <input
                    type="number"
                    id="edit-priority-score"
                    defaultValue={(editingPriority as any).priority_score || 70}
                    min="0"
                    max="100"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex space-x-3 mt-6">
                <button
                  type="submit"
                  className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors"
                >
                  Update Priority
                </button>
                <button
                  onClick={() => setShowEditPriority(false)}
                  className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Accomplishments History Modal */}
      {showAccomplishmentsHistory && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-4xl mx-4 max-h-[80vh] overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-semibold">Accomplishments History</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    Complete history of your progress and achievements
                  </p>
                </div>
                <button
                  onClick={() => setShowAccomplishmentsHistory(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              <AccomplishmentsHistory />
            </div>
          </div>
        </div>
      )}

      <WeeklyProgressReportModal
        open={showProgressReportModal}
        onClose={() => setShowProgressReportModal(false)}
      />

      {/* Points Details Modal */}
      {showPointsDetails && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-4xl mx-4 max-h-[80vh] overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-semibold">{t('points.detailsTitle')}</h3>
                  <p className="text-sm text-gray-600 mt-1">{t('points.detailsSubtitle')}</p>
                </div>
                <button
                  onClick={() => setShowPointsDetails(false)}
                  className="text-gray-500 hover:text-gray-700"
                  aria-label={t('common.close')}
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto max-h-[60vh]">
              <div className="space-y-6">
                <div>
                  <h4 className="text-lg font-medium mb-4">{t('points.timezoneSettings')}</h4>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('points.yourTimezone')}
                      </label>
                      <select
                        value={userTimezone}
                        onChange={(e) => updateUserTimezone(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="America/New_York">Eastern Time (ET)</option>
                        <option value="America/Chicago">Central Time (CT)</option>
                        <option value="America/Denver">Mountain Time (MT)</option>
                        <option value="America/Los_Angeles">Pacific Time (PT)</option>
                        <option value="America/Anchorage">Alaska Time (AKT)</option>
                        <option value="Pacific/Honolulu">Hawaii Time (HST)</option>
                        <option value="Europe/London">London (GMT/BST)</option>
                        <option value="Europe/Paris">Paris (CET/CEST)</option>
                        <option value="Asia/Tokyo">Tokyo (JST)</option>
                        <option value="Asia/Shanghai">Shanghai (CST)</option>
                        <option value="Australia/Sydney">Sydney (AEST/AEDT)</option>
                      </select>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <p className="text-sm text-gray-800">{t('points.timezoneNote')}</p>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-lg font-medium mb-4">{t('points.history')}</h4>
                  <div className="bg-gray-50 rounded-lg p-4 max-h-64 overflow-y-auto">
                    {pointsHistory.length === 0 ? (
                      <div className="text-center py-8">
                        <Target className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <p className="text-gray-600">{t('points.noHistory')}</p>
                        <p className="text-gray-500 text-sm mt-1">{t('points.noHistoryHint')}</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {pointsHistory.map((entry, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between p-3 bg-white rounded border"
                          >
                            <div className="flex items-center space-x-3">
                              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                              <div>
                                <p className="font-medium text-sm">
                                  <TranslatedText text={(entry as any).description} />
                                </p>
                                <p className="text-xs text-gray-500">
                                  {new Date((entry as any).created_at).toLocaleString(
                                    language === 'es' ? 'es-ES' : 'en-US',
                                    {
                                      timeZone: userTimezone,
                                      year: 'numeric',
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    }
                                  )}
                                </p>
                              </div>
                            </div>
                            <span className="font-bold text-green-600">
                              +{(entry as any).points}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-lg font-medium mb-4">{t('points.weeklyBreakdown')}</h4>
                  <div className="grid grid-cols-7 gap-2">
                    {pointsData?.dailyBreakdown?.map((day, index) => {
                      const dayKeys = [
                        'days.sun',
                        'days.mon',
                        'days.tue',
                        'days.wed',
                        'days.thu',
                        'days.fri',
                        'days.sat',
                      ] as const
                      const englishDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                      const dayIndex = englishDays.indexOf(day.dayName)
                      const dayLabel = dayIndex >= 0 ? t(dayKeys[dayIndex]) : day.dayName
                      return (
                        <div key={index} className="text-center p-3 bg-gray-50 rounded">
                          <p className="text-xs text-gray-600">{dayLabel}</p>
                          <p className="font-bold text-lg">{day.points}</p>
                          <p className="text-xs text-gray-500">{day.date}</p>
                        </div>
                      )
                    }) || (
                      <div className="col-span-7 text-center py-8 text-gray-500">
                        {t('points.noBreakdown')}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Priority Form */}
      {showManualPriorityForm && (
        <ManualPriorityForm
          onClose={() => setShowManualPriorityForm(false)}
          onSuccess={() => {
            fetchPriorities()
            setShowManualPriorityForm(false)
          }}
        />
      )}

      {/* Conversational Priority Input */}
      {showConversationalPriorityInput && (
        <ConversationalPriorityInput
          onClose={() => setShowConversationalPriorityInput(false)}
          onSuccess={() => {
            fetchPriorities()
            setShowConversationalPriorityInput(false)
          }}
        />
      )}

      {/* Deleted Priorities Modal */}
      <DeletedPriorities
        isOpen={showDeletedPriorities}
        onClose={() => setShowDeletedPriorities(false)}
      />

      {/* Privacy Policy Footer */}
      <footer className="mt-8 border-t border-gray-200 py-6 text-center">
        <a
          href="/privacy-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
        >
          {t('nav.privacyPolicy')}
        </a>
      </footer>
    </AppShell>
  )
}
