'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Send,
  Brain,
  Heart,
  Target,
  TrendingUp,
  Lightbulb,
  Star,
  MessageCircle,
  User,
  Bot,
  Loader2,
  Sparkles,
  BookOpen,
  Zap,
  Shield,
  Activity,
  DollarSign,
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Settings,
  BarChart3,
  PieChart,
  Volume2,
  VolumeX,
  ShoppingCart,
  Users,
  Mail,
  Flame,
} from 'lucide-react'
import { resolveLifeHackModule, type ResolvedModuleRecommendation } from '@/lib/life-hacks/catalog'
import { MAX_FOLLOW_UP_ACTION_LENGTH, parseFollowUpAction } from '@/lib/life-coach/follow-up-action'

const FOLLOW_UP_URL = '/api/ai/life-coach/follow-up'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  personality_insights?: {
    traits_observed: string[]
    strengths_highlighted: string[]
    growth_areas: string[]
  }
  module_recommendations?: Array<{
    module: string
    reason: string
    connection: string
    module_id?: string
    href?: string
  }>
  actionable_advice?: Array<{
    action: string
    timeline: string
    benefit: string
  }>
  conversation_context?: {
    mood: string
    focus_area: string
    next_steps: string
  }
}

interface PersonalityInsights {
  traits_observed: string[]
  strengths_highlighted: string[]
  growth_areas: string[]
}

interface ModuleRecommendation extends ResolvedModuleRecommendation {
  icon: React.ReactNode
  category: string
}

const moduleIconsById: Record<string, React.ReactNode> = {
  'day-trader': <TrendingUp className="h-5 w-5" />,
  'budget-optimizer': <DollarSign className="h-5 w-5" />,
  'grocery-optimizer': <ShoppingCart className="h-5 w-5" />,
  'fitness-tracker': <Activity className="h-5 w-5" />,
  'relationship-manager': <Users className="h-5 w-5" />,
  'dating-manager': <Heart className="h-5 w-5" />,
  'calendar-ai': <Calendar className="h-5 w-5" />,
  'analytics-dashboard': <BarChart3 className="h-5 w-5" />,
  'focus-enhancer': <Target className="h-5 w-5" />,
  'dream-catcher': <Lightbulb className="h-5 w-5" />,
  'narrative-integration': <Sparkles className="h-5 w-5" />,
  'rewards-self-care': <Star className="h-5 w-5" />,
  'gratitude-journal': <Heart className="h-5 w-5" />,
  'about-me': <User className="h-5 w-5" />,
  'sobriety-tracker': <Shield className="h-5 w-5" />,
  'email-alerts': <Mail className="h-5 w-5" />,
  'fears-to-action': <Flame className="h-5 w-5" />,
  'demon-slayer': <Shield className="h-5 w-5" />,
}

const moduleCategoriesById: Record<string, string> = {
  'day-trader': 'Finance',
  'budget-optimizer': 'Finance',
  'grocery-optimizer': 'Finance',
  'fitness-tracker': 'Health',
  'relationship-manager': 'Social',
  'dating-manager': 'Social',
  'calendar-ai': 'Productivity',
  'analytics-dashboard': 'Analytics',
  'focus-enhancer': 'Wellness',
  'dream-catcher': 'Wellness',
  'narrative-integration': 'Wellness',
  'rewards-self-care': 'Wellness',
  'gratitude-journal': 'Wellness',
  'about-me': 'Wellness',
  'sobriety-tracker': 'Wellness',
  'email-alerts': 'Productivity',
  'fears-to-action': 'Wellness',
  'demon-slayer': 'Wellness',
}

function normalizeModuleRecommendation(rec: {
  module: string
  reason: string
  connection: string
  module_id?: string
  href?: string
}): ModuleRecommendation | null {
  if (rec.module_id && rec.href) {
    return {
      ...rec,
      module_id: rec.module_id,
      href: rec.href,
      icon: moduleIconsById[rec.module_id] || <Lightbulb className="h-5 w-5" />,
      category: moduleCategoriesById[rec.module_id] || 'General',
    }
  }

  const resolved = resolveLifeHackModule(rec.module)
  if (!resolved || resolved.id === 'ai-coach') return null

  return {
    module: resolved.title,
    reason: rec.reason,
    connection: rec.connection,
    module_id: resolved.id,
    href: `/modules/${resolved.id}`,
    icon: moduleIconsById[resolved.id] || <Lightbulb className="h-5 w-5" />,
    category: moduleCategoriesById[resolved.id] || resolved.category,
  }
}

export default function AICoachModule() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputMessage, setInputMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [personalityInsights, setPersonalityInsights] = useState<PersonalityInsights | null>(null)
  const [activeTab, setActiveTab] = useState<'chat' | 'insights' | 'recommendations'>('chat')
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true)
  const [continuousMode, setContinuousMode] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [followUp, setFollowUp] = useState<string | null>(null)
  const [followUpDraft, setFollowUpDraft] = useState<string | null>(null)
  const [followUpLoading, setFollowUpLoading] = useState(true)
  const [followUpLoaded, setFollowUpLoaded] = useState(false)
  const [followUpSaving, setFollowUpSaving] = useState(false)
  const [followUpError, setFollowUpError] = useState('')
  const [followUpNotice, setFollowUpNotice] = useState('')
  const followUpInputRef = useRef<HTMLTextAreaElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const currentAudioRef = useRef<HTMLAudioElement | null>(null)
  const recognitionRef = useRef<any>(null)
  const speechTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const lastSpeechTimeRef = useRef<number>(0)

  const loadFollowUp = async (signal?: AbortSignal) => {
    setFollowUpLoading(true)
    setFollowUpError('')
    try {
      const response = await fetch(FOLLOW_UP_URL, { signal })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      if (signal?.aborted) return
      setFollowUp(parseFollowUpAction(data.action))
      setFollowUpLoaded(true)
    } catch (error) {
      if (!signal?.aborted) {
        setFollowUpError(
          error instanceof Error && error.message
            ? error.message
            : 'Could not load your follow-up action.'
        )
      }
    } finally {
      if (!signal?.aborted) setFollowUpLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void loadFollowUp(controller.signal)
    return () => controller.abort()
  }, [])

  const isEditingFollowUp = followUpDraft !== null
  useEffect(() => {
    if (isEditingFollowUp) followUpInputRef.current?.focus()
  }, [isEditingFollowUp])

  const editFollowUp = (text: string) => {
    setFollowUpDraft(text)
    setFollowUpNotice('')
    setFollowUpError('')
    followUpInputRef.current?.focus()
  }

  const updateFollowUp = async (action: string | null) => {
    if (followUpSaving || !followUpLoaded) return
    setFollowUpSaving(true)
    setFollowUpError('')
    setFollowUpNotice('')
    try {
      const response = await fetch(
        FOLLOW_UP_URL,
        action === null
          ? { method: 'DELETE' }
          : {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action }),
            }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setFollowUp(parseFollowUpAction(data.action))
      setFollowUpDraft(null)
      setFollowUpNotice(action === null ? 'Action dropped.' : 'Action saved for your next visit.')
    } catch (error) {
      setFollowUpError(
        error instanceof Error && error.message
          ? error.message
          : 'Could not update your follow-up action.'
      )
    } finally {
      setFollowUpSaving(false)
    }
  }

  // Initialize speech recognition for continuous mode
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

      if (SpeechRecognition) {
        const recognition = new SpeechRecognition()
        recognition.continuous = true
        recognition.interimResults = true
        recognition.lang = 'en-US'

        recognition.onresult = (event: any) => {
          let finalTranscript = ''
          let interimTranscript = ''

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript
            if (event.results[i].isFinal) {
              finalTranscript += transcript
            } else {
              interimTranscript += transcript
            }
          }

          const currentTranscript = finalTranscript + interimTranscript
          // Stop any playing audio when user speaks
          if (currentAudioRef.current) {
            currentAudioRef.current.pause()
            currentAudioRef.current = null
          }
          setInputMessage(currentTranscript)
          lastSpeechTimeRef.current = Date.now()

          // Auto-submit after 10 seconds of silence in continuous mode
          if (continuousMode && finalTranscript.trim()) {
            if (speechTimeoutRef.current) {
              clearTimeout(speechTimeoutRef.current)
            }

            speechTimeoutRef.current = setTimeout(() => {
              if (finalTranscript.trim() && !isLoading) {
                const messageToSend = finalTranscript.trim()
                setInputMessage('')
                sendMessageDirectly(messageToSend)
              }
            }, 10000) // 10 seconds
          }
        }

        recognition.onerror = (event: any) => {
          if (event.error !== 'no-speech') {
            setIsListening(false)
            if (continuousMode) {
              setTimeout(() => {
                if (continuousMode && recognitionRef.current) {
                  try {
                    recognitionRef.current.start()
                  } catch (error) {
                    // Ignore errors
                  }
                }
              }, 1000)
            }
          }
        }

        recognition.onend = () => {
          setIsListening(false)
          if (continuousMode && recognitionRef.current) {
            setTimeout(() => {
              try {
                recognitionRef.current.start()
              } catch (error) {
                // Ignore errors
              }
            }, 500)
          }
        }

        recognitionRef.current = recognition
      }
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current)
      }
    }
  }, [continuousMode, isLoading])

  // Scroll to bottom when new messages are added
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Initialize with welcome message
  useEffect(() => {
    const welcomeMessage: ChatMessage = {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hello! I'm your Life Coach, and I'm here to help you optimize your life using your Personal AI OS. I have access to all your goals, projects, tasks, habits, and progress data to provide personalized guidance. What would you like to work on today?",
      timestamp: new Date(),
      conversation_context: {
        mood: 'welcoming',
        focus_area: 'getting_started',
        next_steps: 'Ask me anything about your goals, habits, or how to improve your life!',
      },
    }
    setMessages([welcomeMessage])
  }, [])

  const sendMessageDirectly = async (messageText: string) => {
    if (!messageText.trim() || isLoading) return

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: messageText,
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setIsLoading(true)

    try {
      const response = await fetch('/api/ai/life-coach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: messageText,
          conversation_history: messages.slice(-10).map((msg) => ({
            role: msg.role,
            content: msg.content,
          })),
        }),
      })

      if (response.ok) {
        const data = await response.json()
        const assistantMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: data.response,
          timestamp: new Date(),
          personality_insights: data.personality_insights,
          module_recommendations: data.module_recommendations,
          actionable_advice: data.actionable_advice,
          conversation_context: data.conversation_context,
        }

        setMessages((prev) => [...prev, assistantMessage])

        // Update personality insights if provided
        if (data.personality_insights) {
          setPersonalityInsights(data.personality_insights)
        }

        // Speak AI response using OpenAI TTS (if voice is enabled)
        if (data.response && isVoiceEnabled) {
          speakWithOpenAI(data.response)
        }

        // In continuous mode, restart listening after AI responds
        if (continuousMode && recognitionRef.current && !isListening) {
          setTimeout(() => {
            try {
              recognitionRef.current?.start()
            } catch (error) {
              // Ignore errors when already listening
            }
          }, 1000)
        }
      } else {
        const errorData = await response.json()
        const errorMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `I apologize, but I'm having trouble processing your request right now. ${errorData.error || 'Please try again in a moment.'}`,
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, errorMessage])
      }
    } catch (error) {
      console.error('Error sending message:', error)
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content:
          "I'm sorry, I'm experiencing some technical difficulties. Please try again in a moment.",
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const sendMessage = async () => {
    if (!inputMessage.trim() || isLoading) return
    const messageToSend = inputMessage.trim()
    setInputMessage('')
    await sendMessageDirectly(messageToSend)
  }

  const speakWithOpenAI = async (text: string) => {
    if (!isVoiceEnabled) return

    // Stop any current audio immediately to prevent overlapping voices
    const currentAudio = currentAudioRef.current
    if (currentAudio) {
      currentAudio.pause()
      currentAudioRef.current = null
    }

    // Also cancel any browser TTS
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }

    const cleanText = text.replace(/\*\*/g, '').replace(/\n/g, ' ').trim()

    // Use OpenAI TTS (primary)
    try {
      const openaiResponse = await fetch('/api/openai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: cleanText,
          voice: 'alloy',
        }),
      })

      if (openaiResponse.ok) {
        const openaiBlob = await openaiResponse.blob()

        // Double-check: stop any audio that might have started while fetching
        const existingAudio = currentAudioRef.current
        if (existingAudio) {
          existingAudio.pause()
          currentAudioRef.current = null
        }

        const audioUrl = URL.createObjectURL(openaiBlob)
        const audio = new Audio(audioUrl)
        currentAudioRef.current = audio

        audio.onended = () => {
          URL.revokeObjectURL(audioUrl)
          currentAudioRef.current = null

          // In continuous mode, restart listening after AI finishes speaking
          if (continuousMode && recognitionRef.current && !isListening) {
            setTimeout(() => {
              try {
                recognitionRef.current?.start()
              } catch (error) {
                // Ignore errors when already listening
              }
            }, 500)
          }
        }

        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl)
          currentAudioRef.current = null
          // Fallback to browser TTS
          if (typeof window !== 'undefined' && window.speechSynthesis) {
            const utterance = new SpeechSynthesisUtterance(cleanText)
            utterance.rate = 0.9
            utterance.pitch = 1
            utterance.volume = 0.8
            window.speechSynthesis.speak(utterance)
          }
        }

        await audio.play()
      } else {
        console.warn('OpenAI TTS failed, falling back to browser TTS')
        // Fallback to browser TTS
        if (typeof window !== 'undefined' && window.speechSynthesis) {
          const utterance = new SpeechSynthesisUtterance(cleanText)
          utterance.rate = 0.9
          utterance.pitch = 1
          utterance.volume = 0.8
          window.speechSynthesis.speak(utterance)
        }
      }
    } catch (error) {
      console.error('Error playing OpenAI TTS audio:', error)
      // Fallback to browser TTS
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        const utterance = new SpeechSynthesisUtterance(cleanText)
        utterance.rate = 0.9
        utterance.pitch = 1
        utterance.volume = 0.8
        window.speechSynthesis.speak(utterance)
      }
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const getModuleRecommendations = (): ModuleRecommendation[] => {
    const recommendations: ModuleRecommendation[] = []

    messages.forEach((message) => {
      if (message.module_recommendations) {
        message.module_recommendations.forEach((rec) => {
          const normalized = normalizeModuleRecommendation(rec)
          if (!normalized) return
          if (!recommendations.find((r) => r.module_id === normalized.module_id)) {
            recommendations.push(normalized)
          }
        })
      }
    })

    return recommendations
  }

  const getActionableAdvice = () => {
    const advice: Array<{
      action: string
      timeline: string
      benefit: string
      source: string
    }> = []

    messages.forEach((message) => {
      if (message.actionable_advice) {
        message.actionable_advice.forEach((adv) => {
          advice.push({
            ...adv,
            source: message.content.substring(0, 50) + '...',
          })
        })
      }
    })

    return advice
  }

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  }

  const getTraitColor = (trait: string) => {
    const positiveTraits = [
      'highly_productive',
      'goal_oriented',
      'habit_focused',
      'learning_oriented',
      'achievement_focused',
      'highly_engaged',
    ]
    const neutralTraits = ['productive', 'habit_aware', 'balanced']

    if (positiveTraits.includes(trait)) return 'text-green-600 bg-green-100'
    if (neutralTraits.includes(trait)) return 'text-blue-600 bg-blue-100'
    return 'text-gray-600 bg-gray-100'
  }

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
                  <Brain className="h-8 w-8 mr-3 text-purple-600" />
                  Life Coach
                </h1>
                <p className="text-sm text-gray-600">
                  Your personalized coach with insights from your entire Personal AI OS data
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Chat Interface */}
          <div className="lg:col-span-3">
            <section
              aria-labelledby="coach-follow-up"
              className="mb-4 rounded-lg border border-purple-200 bg-white p-4"
            >
              <h2 id="coach-follow-up" className="font-semibold text-gray-900">
                Your follow-up action
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                Life Coach remembers one action you agree to. It never becomes a dashboard task.
              </p>
              {followUpLoading && (
                <p role="status" className="mt-2 text-sm text-gray-600">
                  Loading your action…
                </p>
              )}
              {followUpError && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {followUpError}
                </p>
              )}
              {followUpNotice && (
                <p role="status" className="mt-2 text-sm text-green-700">
                  {followUpNotice}
                </p>
              )}
              {!followUpLoaded && !followUpLoading && (
                <button
                  type="button"
                  className="mt-2 text-sm text-purple-700 underline"
                  onClick={() => void loadFollowUp()}
                >
                  Retry loading
                </button>
              )}
              {followUpLoaded && (
                <>
                  {followUp && (
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-900">
                      <strong>Last agreed action:</strong> {followUp}
                    </p>
                  )}
                  {followUpDraft !== null ? (
                    <form
                      className="mt-3 space-y-2"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const action = parseFollowUpAction(followUpDraft)
                        if (action) void updateFollowUp(action)
                      }}
                    >
                      <label htmlFor="coach-action-text" className="block text-sm font-medium">
                        What will you do next?
                      </label>
                      <textarea
                        id="coach-action-text"
                        ref={followUpInputRef}
                        value={followUpDraft}
                        onChange={(event) => setFollowUpDraft(event.target.value)}
                        maxLength={MAX_FOLLOW_UP_ACTION_LENGTH}
                        disabled={followUpSaving}
                        rows={2}
                        className="w-full rounded-md border border-gray-300 p-2 text-sm"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={followUpSaving || !parseFollowUpAction(followUpDraft)}
                          className="rounded-md bg-purple-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                        >
                          {followUpSaving ? 'Saving…' : followUp ? 'Replace action' : 'Save action'}
                        </button>
                        <button
                          type="button"
                          disabled={followUpSaving}
                          onClick={() => {
                            setFollowUpDraft(null)
                            setFollowUpError('')
                          }}
                          className="rounded-md border px-3 py-2 text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : followUp ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-md border px-3 py-2 text-sm"
                        disabled={followUpSaving}
                        onClick={() => {
                          setFollowUpError('')
                          setFollowUpNotice('Action kept for your next visit.')
                        }}
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        className="rounded-md border px-3 py-2 text-sm"
                        disabled={followUpSaving}
                        onClick={() => editFollowUp(followUp)}
                      >
                        Revise
                      </button>
                      <button
                        type="button"
                        className="rounded-md border px-3 py-2 text-sm text-red-700"
                        disabled={followUpSaving}
                        onClick={() => void updateFollowUp(null)}
                      >
                        {followUpSaving ? 'Dropping…' : 'Drop'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="mt-3 rounded-md border px-3 py-2 text-sm"
                      onClick={() => editFollowUp('')}
                    >
                      Set an action
                    </button>
                  )}
                </>
              )}
            </section>
            <div className="bg-white rounded-lg border border-gray-200 h-[600px] flex flex-col">
              {/* Chat Header */}
              <div className="border-b border-gray-200 p-4">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-purple-100 rounded-full">
                    <Brain className="h-5 w-5 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Life Coach</h3>
                    <p className="text-sm text-gray-600">
                      Analyzing your goals, habits, and progress
                    </p>
                  </div>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] ${message.role === 'user' ? 'order-2' : 'order-1'}`}
                    >
                      <div
                        className={`flex items-start space-x-2 ${message.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}
                      >
                        <div
                          className={`p-2 rounded-full ${
                            message.role === 'user'
                              ? 'bg-blue-100 text-blue-600'
                              : 'bg-purple-100 text-purple-600'
                          }`}
                        >
                          {message.role === 'user' ? (
                            <User className="h-4 w-4" />
                          ) : (
                            <Bot className="h-4 w-4" />
                          )}
                        </div>
                        <div
                          className={`rounded-lg p-3 ${
                            message.role === 'user'
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 text-gray-900'
                          }`}
                        >
                          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                          <p
                            className={`text-xs mt-1 ${
                              message.role === 'user' ? 'text-blue-100' : 'text-gray-500'
                            }`}
                          >
                            {formatTime(message.timestamp)}
                          </p>
                        </div>
                      </div>

                      {/* Personality Insights */}
                      {message.personality_insights && (
                        <div className="mt-2 ml-10 bg-purple-50 border border-purple-200 rounded-lg p-3">
                          <h4 className="text-sm font-medium text-purple-800 mb-2 flex items-center">
                            <Sparkles className="h-4 w-4 mr-1" />
                            Personality Insights
                          </h4>
                          <div className="space-y-2">
                            {message.personality_insights.traits_observed.length > 0 && (
                              <div>
                                <p className="text-xs font-medium text-purple-700">
                                  Observed Traits:
                                </p>
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {message.personality_insights.traits_observed.map(
                                    (trait, index) => (
                                      <span
                                        key={index}
                                        className={`px-2 py-1 text-xs rounded-full ${getTraitColor(trait)}`}
                                      >
                                        {trait.replace(/_/g, ' ')}
                                      </span>
                                    )
                                  )}
                                </div>
                              </div>
                            )}
                            {message.personality_insights.strengths_highlighted.length > 0 && (
                              <div>
                                <p className="text-xs font-medium text-green-700">Strengths:</p>
                                <ul className="text-xs text-green-600 mt-1">
                                  {message.personality_insights.strengths_highlighted.map(
                                    (strength, index) => (
                                      <li key={index} className="flex items-center">
                                        <CheckCircle className="h-3 w-3 mr-1" />
                                        {strength}
                                      </li>
                                    )
                                  )}
                                </ul>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Module Recommendations */}
                      {message.module_recommendations &&
                        message.module_recommendations.length > 0 && (
                          <div className="mt-2 ml-10 bg-blue-50 border border-blue-200 rounded-lg p-3">
                            <h4 className="text-sm font-medium text-blue-800 mb-2 flex items-center">
                              <Lightbulb className="h-4 w-4 mr-1" />
                              Recommended Modules
                            </h4>
                            <div className="space-y-2">
                              {message.module_recommendations
                                .map((rec) => normalizeModuleRecommendation(rec))
                                .filter(Boolean)
                                .map((rec, index) => (
                                  <div key={index} className="bg-white rounded p-2">
                                    <div className="flex items-center space-x-2 mb-1">
                                      {rec!.icon}
                                      <Link
                                        href={rec!.href}
                                        className="font-medium text-sm text-blue-700 hover:underline"
                                      >
                                        {rec!.module}
                                      </Link>
                                      <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                                        {rec!.category}
                                      </span>
                                    </div>
                                    <p className="text-xs text-gray-600">{rec!.reason}</p>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                      {/* Actionable Advice */}
                      {message.actionable_advice && message.actionable_advice.length > 0 && (
                        <div className="mt-2 ml-10 bg-green-50 border border-green-200 rounded-lg p-3">
                          <h4 className="text-sm font-medium text-green-800 mb-2 flex items-center">
                            <Target className="h-4 w-4 mr-1" />
                            Actionable Advice
                          </h4>
                          <div className="space-y-2">
                            {message.actionable_advice.map((advice, index) => (
                              <div key={index} className="bg-white rounded p-2">
                                <p className="text-sm font-medium text-gray-900">{advice.action}</p>
                                <div className="flex items-center space-x-4 mt-1">
                                  <span className="text-xs text-blue-600">
                                    ⏰ {advice.timeline}
                                  </span>
                                  <span className="text-xs text-green-600">
                                    ✨ {advice.benefit}
                                  </span>
                                </div>
                                {followUpLoaded && parseFollowUpAction(advice.action) && (
                                  <button
                                    type="button"
                                    disabled={followUpSaving}
                                    onClick={() => editFollowUp(advice.action.trim())}
                                    className="mt-2 text-xs font-medium text-purple-700 underline"
                                  >
                                    Choose as follow-up
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex justify-start">
                    <div className="flex items-start space-x-2">
                      <div className="p-2 bg-purple-100 rounded-full">
                        <Bot className="h-4 w-4 text-purple-600" />
                      </div>
                      <div className="bg-gray-100 rounded-lg p-3">
                        <div className="flex items-center space-x-2">
                          <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
                          <span className="text-sm text-gray-600">
                            Analyzing your data and crafting a response...
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="border-t border-gray-200 p-4">
                <div className="flex space-x-2">
                  <textarea
                    value={inputMessage}
                    onChange={(e) => {
                      // Stop any playing audio when user types
                      if (currentAudioRef.current) {
                        currentAudioRef.current.pause()
                        currentAudioRef.current = null
                      }
                      setInputMessage(e.target.value)
                    }}
                    onKeyPress={handleKeyPress}
                    placeholder="Ask me anything about your goals, habits, or how to improve your life..."
                    className="flex-1 resize-none border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    rows={2}
                    disabled={isLoading}
                  />
                  <button
                    onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
                    className={`p-2 rounded-lg transition-colors ${
                      isVoiceEnabled
                        ? 'bg-green-500 text-white hover:bg-green-600'
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                    title={isVoiceEnabled ? 'Disable voice output' : 'Enable voice output'}
                  >
                    {isVoiceEnabled ? (
                      <Volume2 className="h-4 w-4" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    onClick={sendMessage}
                    disabled={!inputMessage.trim() || isLoading}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            <div className="space-y-6">
              {/* Quick Actions */}
              <div className="bg-white rounded-lg border border-gray-200 p-4">
                <h3 className="font-semibold mb-3 flex items-center">
                  <Zap className="h-4 w-4 mr-2" />
                  Quick Actions
                </h3>
                <div className="space-y-2">
                  <button
                    onClick={() => setInputMessage('Help me prioritize my goals')}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded"
                  >
                    🎯 Prioritize Goals
                  </button>
                  <button
                    onClick={() => setInputMessage('Analyze my productivity patterns')}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded"
                  >
                    📊 Productivity Analysis
                  </button>
                  <button
                    onClick={() => setInputMessage('Suggest new habits to build')}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded"
                  >
                    🔄 Habit Suggestions
                  </button>
                  <button
                    onClick={() => setInputMessage('What modules should I try?')}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded"
                  >
                    🧩 Module Recommendations
                  </button>
                  <button
                    onClick={() => setInputMessage('Help me stay motivated')}
                    className="w-full text-left p-2 text-sm hover:bg-gray-50 rounded"
                  >
                    💪 Motivation Boost
                  </button>
                </div>
              </div>

              {/* Module Recommendations */}
              {getModuleRecommendations().length > 0 && (
                <div className="bg-white rounded-lg border border-gray-200 p-4">
                  <h3 className="font-semibold mb-3 flex items-center">
                    <Lightbulb className="h-4 w-4 mr-2" />
                    Recommended Modules
                  </h3>
                  <div className="space-y-2">
                    {getModuleRecommendations()
                      .slice(0, 3)
                      .map((rec, index) => (
                        <div key={index} className="p-2 bg-gray-50 rounded">
                          <div className="flex items-center space-x-2 mb-1">
                            {rec.icon}
                            <Link
                              href={rec.href}
                              className="text-sm font-medium text-blue-700 hover:underline"
                            >
                              {rec.module}
                            </Link>
                          </div>
                          <p className="text-xs text-gray-600">{rec.reason}</p>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Actionable Advice */}
              {getActionableAdvice().length > 0 && (
                <div className="bg-white rounded-lg border border-gray-200 p-4">
                  <h3 className="font-semibold mb-3 flex items-center">
                    <Target className="h-4 w-4 mr-2" />
                    Suggested actions
                  </h3>
                  <div className="space-y-2">
                    {getActionableAdvice()
                      .slice(0, 3)
                      .map((advice, index) => (
                        <div key={index} className="p-2 bg-green-50 rounded">
                          <p className="text-sm font-medium text-green-800">{advice.action}</p>
                          <p className="text-xs text-green-600">⏰ {advice.timeline}</p>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Personality Insights */}
              {personalityInsights && (
                <div className="bg-white rounded-lg border border-gray-200 p-4">
                  <h3 className="font-semibold mb-3 flex items-center">
                    <Sparkles className="h-4 w-4 mr-2" />
                    Your Profile
                  </h3>
                  <div className="space-y-3">
                    {personalityInsights.traits_observed.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-gray-700 mb-1">Traits:</p>
                        <div className="flex flex-wrap gap-1">
                          {personalityInsights.traits_observed.slice(0, 3).map((trait, index) => (
                            <span
                              key={index}
                              className={`px-2 py-1 text-xs rounded-full ${getTraitColor(trait)}`}
                            >
                              {trait.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {personalityInsights.strengths_highlighted.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-green-700 mb-1">Strengths:</p>
                        <ul className="text-xs text-green-600">
                          {personalityInsights.strengths_highlighted
                            .slice(0, 2)
                            .map((strength, index) => (
                              <li key={index} className="flex items-center">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                {strength}
                              </li>
                            ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
