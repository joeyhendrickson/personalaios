'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'
import { monthlyStandardDisplay } from '@/lib/pricing'

export type Language = 'en' | 'es'

interface LanguageContextType {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: string, params?: Record<string, any>) => string
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined)

// Translation files
const translations = {
  en: {
    // Dashboard
    'nav.dashboard': 'Dashboard',
    'nav.home': 'Dashboard',
    'nav.modules': 'Stacks',
    'nav.calendar': 'Calendar',
    'nav.tasks': 'Today',
    'nav.advisors': 'Life Talk',
    'nav.insights': 'Insights',
    'nav.connections': 'Relationships',
    'nav.settings': 'Profile',
    'nav.admin': 'Admin',
    'nav.profile': 'Profile',
    'nav.signOut': 'Sign Out',
    'shell.goodMorning': 'Good morning, {name}',
    'shell.goodAfternoon': 'Good afternoon, {name}',
    'shell.goodEvening': 'Good evening, {name}',
    'shell.tagline': "Let's build your best life.",
    'shell.quote': 'Life is short. Build the life you actually want to live.',
    'glance.title': 'Today at a Glance',
    'dashboard.myDashboard': 'My Dashboard',
    'glance.todaysPlan': "Today's Plan",
    'glance.health': 'Health',
    'glance.financial': 'Financial Overview',
    'glance.upcoming': 'Upcoming',
    'glance.topFocus': 'Top Focus',
    'glance.aiInsight': 'AI Insight',
    'glance.tasksLeft': '{count} tasks left',
    'glance.noTasks': 'No open tasks yet.',
    'glance.addTasks': 'Add tasks →',
    'glance.noHealth': 'Connect Fitness Tracker to see sleep, steps, and readiness.',
    'glance.openFitness': 'Open Fitness Tracker →',
    'glance.noFinance': 'Connect Budget Master to see net worth, cash, and investments.',
    'glance.openBudget': 'Open Budget Master →',
    'glance.noUpcoming': 'No upcoming dates yet.',
    'timeline.heading': 'Upcoming timeline',
    'timeline.empty':
      'Add due dates on tasks or milestone dates on projects to see what is coming up.',
    'timeline.addDatesCta': 'Open tasks',
    'timeline.badgeTask': 'Task',
    'timeline.badgeMilestone': 'Milestone',
    'timeline.priorityHigh': 'High',
    'timeline.overdue': 'Overdue',
    'timeline.missingDueDates': '{count} open tasks have no due date',
    'glance.viewCalendar': 'View calendar →',
    'glance.nextStep': 'Next step',
    'glance.keepGoing': 'Keep going — you are making progress.',
    'glance.noFocus': 'Set a goal or project to track your top focus.',
    'glance.addGoal': 'Add a goal →',
    'welcome.title': 'Welcome back',
    'welcome.subtitle': 'Ready to tackle your goals today?',

    // Dashboard sections
    'section.priorities': 'Priorities',
    'section.goals': 'Goals',
    'section.projects': 'Projects',
    'section.habits': 'Habits',
    'section.tasks': 'Tasks',
    'section.aiAdvisor': 'AI Advisor',
    'section.categoryProgress': 'Category Progress',
    'section.recentAccomplishments': 'Recent Accomplishments',
    'section.education': 'Education',

    // Priorities
    'priorities.title': 'What needs your attention right now',
    'priorities.addManual': 'Add Manual Priority',
    'priorities.addPriority': 'Add Priority',
    'priorities.aiRecommend': 'AI Recommend',
    'priorities.completed': 'Completed',

    // Goals
    'goals.title': 'Long-term objectives and aspirations',
    'goals.addGoal': 'Add Goal',
    'goals.completed': 'Completed',
    'goals.noGoals': 'No goals set yet. Create your first goal to get started!',
    'goals.priority': 'Priority',
    'goals.priorityLevel': 'Priority Level (1-5)',
    'goals.priorityScore': 'Priority Score (0-100)',
    'goals.current': 'Current',
    'goals.target': 'Target',

    // Projects
    'projects.title': 'Measurable things I really need to achieve in my life right now',
    'projects.addProject': 'Add Project',
    'projects.completed': 'Completed',
    'projects.categorize': 'Categorize',
    'projects.viewDetails': 'View Details',
    'projects.pointsRemaining': 'points remaining',
    'projects.noProjects': 'No projects yet. Create your first project to get started!',

    // Habits
    'habits.title': 'Daily routines and behaviors',
    'habits.addHabit': 'Add Habit',
    'habits.ideas': 'Ideas',
    'habits.completed': 'Completed',
    'habits.noHabits': 'No habits set yet. Create your first habit to get started!',

    // Tasks
    'tasks.title': 'Daily tasks and to-dos',
    'tasks.addTask': 'Add Task',
    'tasks.completed': 'Completed',
    'tasks.noTasks': 'No tasks yet. Create your first task to get started!',

    // AI Advisor
    'aiAdvisor.title': 'AI Advisor',
    'aiAdvisor.description': 'help me organize my life and get things done',
    'aiAdvisor.ready': 'Ready to help!',
    'aiAdvisor.prompt': 'Ask me anything about your strategy for the day',
    'aiAdvisor.startChat': 'Start Chat',

    // Task Advisor
    'taskAdvisor.title': 'Task Advisor',
    'taskAdvisor.loading': 'Loading recommendations...',
    'taskAdvisor.basedOn': 'Based on highest priority projects',
    'taskAdvisor.refresh': 'Refresh recommendations',
    'taskAdvisor.recommend': 'Get recommendations',
    'taskAdvisor.recommendPrompt':
      'Click to generate AI task recommendations based on your projects.',
    'taskAdvisor.quickWin': 'Quick Win',
    'taskAdvisor.highImpact': 'High Impact',
    'taskAdvisor.strategic': 'Strategic',
    'taskAdvisor.general': 'General',
    'taskAdvisor.addToTasks': 'Add to Tasks',
    'taskAdvisor.noRecommendations': 'No recommendations available',

    // Category Progress
    'categoryProgress.title': 'Track your progress across different life areas',
    'categoryProgress.category': 'Category',
    'categoryProgress.quickMoney': 'Quick Money',
    'categoryProgress.health': 'Health',
    'categoryProgress.relationships': 'Relationships',
    'categoryProgress.career': 'Career',
    'categoryProgress.education': 'Education',
    'categoryProgress.innovation': 'Innovation',
    'categoryProgress.other': 'Other',

    // Recent Accomplishments
    'accomplishments.title': 'Recent Accomplishments',
    'accomplishments.description': 'Celebrate your recent wins and achievements',

    // Education
    'education.title': 'Education',
    'education.description': 'Learning and certifications',

    // Radial cards
    'radial.todayPoints': "Today's Points",
    'radial.weeklyProgress': 'Weekly Points Earned',
    'radial.habitStreak': 'Habit Streak',
    'radial.strategicInsights': 'Strategic Insights',
    'radial.motivational.incredible':
      "🔥 INCREDIBLE! You're crushing it today! Keep this momentum going and push even higher! 🚀",
    'radial.motivational.excellent':
      "💪 Excellent progress! You're on fire today. Let's push for 500+ points!",
    'radial.motivational.great':
      "🎯 Great momentum! You're building serious progress. Keep attacking those projects!",
    'radial.motivational.goodStart':
      "🌟 Good start! You're building momentum. Let's push for 300+ points today!",
    'radial.motivational.started':
      "🚀 You've started! Every point counts. Let's build this into a productive day!",
    'radial.dailyWeeklyPoints': 'Daily & Weekly Points ({timezone})',
    'radial.analyzing': 'Analyzing...',
    'radial.leading': 'Leading',
    'radial.totalPoints': 'Total Points',

    // Chat Interface
    'chat.title': 'Life Coach',
    'chat.subtitle': 'Your personal AI assistant for productivity and growth',
    'chat.inputPlaceholder': 'Ask me anything about your goals, habits, or productivity...',
    'chat.quickActions.wakeUp': 'Wake Up',
    'chat.quickActions.happyDay': 'Happy Day',
    'chat.quickActions.checkIn': 'Check-In',
    'chat.quickActions.wellnessUpdate': 'Wellness Update',
    'chat.quickActions.menuTitle': 'Quick prompts',
    'chat.wakeWord.label': 'Hey Lifestacks',
    'chat.wakeWord.hint':
      'Keeps the microphone listening for "Hey Lifestacks" on this tab. Uncheck to turn the mic off.',
    'chat.wakeWord.hintShort': 'mic on — uncheck to turn off',
    'chat.wakeWord.enabledNote':
      'Microphone is listening for "Hey Lifestacks". Uncheck above to turn off.',
    'chat.wakeWord.unsupported': 'Voice wake word is not supported in this browser.',
    'chat.voiceSession.start': 'Talk to Advisor',
    'chat.voiceSession.stop': 'Stop microphone',
    'chat.voiceSession.listening': 'Microphone on — listening…',
    'chat.voiceSession.processing': 'Thinking…',
    'chat.voiceSession.speaking': 'Advisor speaking — you can interrupt',
    'chat.voiceSession.hint': 'Tap Stop microphone (✕) when you are done talking',
    'chat.voiceSession.interruptHint': 'Tap here or speak to interrupt',
    'chat.voiceSession.unsupported': 'Voice conversation is not supported in this browser.',

    // Homepage
    'home.dashboard': 'Dashboard',
    'home.signIn': 'Sign In',
    'home.createAccount': 'Create Account',
    'home.goToDashboard': 'Go to Dashboard',
    'home.tagline': 'Stack your life, powered by AI.',
    'home.subtitle': 'Your goals, habits, and Stacks — stacked.',

    // Trial
    'trial.expired': 'Trial Expired',
    'trial.expiredMessage': 'Your free trial has ended. Upgrade to continue using Life Stacks.',
    'trial.upgradeNow': 'Upgrade Now',
    'trial.expiresToday': 'Trial Expires Today!',
    'trial.expiresTomorrow': 'Trial Expires Tomorrow!',
    'trial.expiresInDays': 'Trial Expires in {days} Days',
    'trial.upgradeMessage': 'Upgrade to Standard Plan to keep your access and data.',
    'trial.upgradePrice': `Upgrade - ${monthlyStandardDisplay}/month`,
    'trial.active': 'Free Trial Active',
    'trial.daysRemaining': '{days} days remaining in your free trial.',

    // Points
    'points.daily': 'Daily Points',
    'points.weekly': 'Weekly Points',
    'points.dailyBreakdown': 'Daily Breakdown',
    'points.noData': 'No data available',

    // AI Messages
    'ai.readyToMakeTodayCount':
      '🎯 Ready to make today count? Pick a project and start building momentum!',
    'ai.noInsightsAvailable': 'No insights available',

    // Navigation
    'nav.import': 'Import',
    'nav.privacyPolicy': 'Privacy Policy',

    // Empty States
    'empty.noPriorities': 'No priorities set, generate AI recommendations...',
    'empty.generateAI': 'Generate AI',
    'empty.viewDeleted': 'View Deleted',
    'empty.noCategories': 'No categories yet... add your first category to get started!',
    'empty.noHabits': 'No habits yet... add your first habit to get started!',
    'empty.importDefaultHabits': 'Import Default Habits',
    'empty.noEducation': 'No education items yet... add your first education item to get started!',
    'empty.importDefaultEducation': 'Import Default Education Items',

    // Actions
    'actions.doubleClickToCascade': 'Double click to cascade',
    'actions.addGoal': 'Add Goal',

    // Modules/Stacks
    'modules.title': 'Stacks',
    'modules.subtitle': 'Powerful tools to complete your projects and goals',
    'modules.searchPlaceholder': 'Search Stacks...',
    'modules.needFilter': 'What I need now',
    'modules.need.all': 'Anything I need',
    'modules.need.find-direction': 'Find direction',
    'modules.need.handle-money': 'Handle money',
    'modules.need.get-healthier': 'Get healthier',
    'modules.need.stay-on-track': 'Stay on track',
    'modules.need.connect': 'Connect',
    'modules.need.feel-lighter': 'Feel lighter',
    'modules.need.write-reflect': 'Write & reflect',
    'modules.need.see-progress': 'See progress',
    'modules.backToDashboard': 'Back to Dashboard',
    'modules.loading': 'Loading Stacks...',
    'modules.activeSection': 'Active Stacks',
    'modules.activeSectionHint': "Stacks you're currently using",
    'modules.availableSection': 'Available Stacks',
    'modules.availableSectionHint':
      'Install new Stacks as tools to help you complete your projects and reach your goals.',
    'modules.searchResults': 'Search results',
    'modules.searchResultsHint': 'Most relevant Stacks first',
    'modules.open': 'Open',
    'modules.install': 'Install',
    'modules.installing': 'Installing...',
    'modules.lastUsed': 'Last used:',
    'modules.never': 'Never',
    'modules.features': 'Features:',
    'modules.featureCount': '{count} features',
    'modules.noResults': 'No Stacks found',
    'modules.noResultsHint': 'Try adjusting your search or filter criteria',
    'modules.noSearchResultsHint':
      "Try different keywords — search looks across every Stack and what it's for.",
    'modules.category.All': 'All',
    'modules.category.Finance': 'Finance',
    'modules.category.Productivity': 'Productivity',
    'modules.category.Health': 'Health',
    'modules.category.Social': 'Social',
    'modules.category.Education': 'Education',
    'modules.category.Analytics': 'Analytics',
    'modules.category.Wellness': 'Wellness',
    'modules.status.available': 'Available',
    'modules.status.installed': 'Installed',
    'modules.status.premium': 'Premium',

    // Profile
    'profile.title': 'Your Profile',
    'profile.subtitle': 'Manage your account and view your productivity statistics',
    'profile.accountInfo': 'Account Information',
    'profile.productivityStats': 'Your Productivity Stats',
    'profile.statsSubtitle': 'Track your progress and achievements',
    'profile.totalGoals': 'Total Goals',
    'profile.totalTasks': 'Total Tasks',
    'profile.completed': 'Completed',
    'profile.totalPoints': 'Total Points',
    'profile.quickActions': 'Quick Actions',
    'profile.quickActionsSubtitle': 'Manage your productivity system',
    'profile.goToDashboard': 'Go to Dashboard',
    'profile.lifeHacks': 'Stacks',
    'profile.signOut': 'Sign Out',

    // Rewards & Self-Care
    'rewards.title': 'Rewards & Self-Care',
    'rewards.subtitle': 'Exchange your points for rewards and track your progress',
    'rewards.availablePoints': 'Available Points',
    'rewards.totalEarned': 'Total Earned',
    'rewards.redeemed': 'Redeemed',
    'rewards.availableRewards': 'Available Rewards',
    'rewards.partnerRewards': 'Partner Rewards',
    'rewards.redeemedRewards': 'Redeemed Rewards',
    'rewards.redeem': 'Redeem',
    'rewards.add': 'Add',
    'rewards.edit': 'Edit',
    'rewards.delete': 'Delete',
    'rewards.createCustom': 'Create Custom Reward',
    'rewards.noRewards': 'No redeemed rewards yet',
    'rewards.noRewardsSubtitle': 'Redeem rewards from the Available Rewards tab to see them here',

    // Trophies
    'trophies.dailySelfAwareness': 'Daily Self-Awareness',
    'trophies.dailySelfAwarenessSubtitle': 'Trophies Earned for Daily Login and Review',
    'trophies.habitMastery': 'Habit Mastery',
    'trophies.habitMasterySubtitle': 'Trophies earned for cumulative habit completions',
    'trophies.currentStreak': 'Current Streak',
    'trophies.longestStreak': 'Longest Streak',
    'trophies.totalSignIns': 'Total Sign-Ins',
    'trophies.totalCompletions': 'Total Habit Completions',
    'trophies.nextTrophy': 'Next:',
    'trophies.earnedTrophies': 'Earned Trophies',
    'trophies.upcomingTrophies': 'Upcoming Trophies',
    'trophies.earnedAt': 'Earned at',
    'trophies.completions': 'completions',

    // Form fields
    'form.email': 'Email',
    'form.password': 'Password',
    'form.fullName': 'Full Name',
    'form.enterEmail': 'Enter your email',
    'form.enterPassword': 'Enter your password',
    'form.enterName': 'Enter your full name',
    'form.signIn': 'Sign In',
    'form.subscribe': `Subscribe - ${monthlyStandardDisplay}/month`,
    'form.signingIn': 'Signing In...',
    'form.processing': 'Processing...',
    'form.explorePlans': 'Or explore other plans →',

    // Common
    'common.loading': 'Loading...',
    'common.error': 'Error',
    'common.success': 'Success',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.delete': 'Delete',
    'common.edit': 'Edit',
    'common.add': 'Add',
    'common.view': 'View',
    'common.stacks': 'Stacks',
    'common.close': 'Close',
    'common.back': 'Back',
    'common.next': 'Next',
    'common.previous': 'Previous',
    'common.yes': 'Yes',
    'common.no': 'No',
    'common.ok': 'OK',
    'common.active': 'Active',
    'common.hideStacks': 'Hide stacks',
    'common.all': 'All',
    'common.item': 'Item',
    'common.showLess': 'Show Less',
    'common.analyzing': 'Analyzing...',
    'common.taskAdded': 'Task added successfully!',
    'common.taskAddFailed': 'Failed to add task',
    'common.projectTitleRequired': 'Please enter a project title',
    'common.categoryRequired': 'Please select a category',
    'common.projectCreated': 'Project created successfully!',
    'common.projectCreateFailed': 'Failed to create project. Please try again.',
    'common.taskTitleRequired': 'Please enter a task title',
    'common.projectRequiredForTask': 'Please select a project for this task',
    'common.taskCreated': 'Task created successfully!',
    'common.taskCreateFailed': 'Error creating task. Please try again.',
    'common.projectDeleted': 'Project deleted successfully!',
    'common.goalDeleted': 'Goal deleted successfully!',
    'common.taskDeleted': 'Task deleted successfully!',
    'common.noWeekAvailable': 'No week available. Please create a week first.',
    'common.categorizationTimeout': 'Categorization timed out. Please try again.',
    'common.goalAdded': 'Goal added to dashboard!',
    'common.goalAddFailed': 'Failed to add goal to dashboard',
    'common.dismissFailed': 'Failed to dismiss recommendation',
    'common.signOutFailed': 'Error signing out. Please try again.',
    'common.aiContextRefreshFailed': 'Failed to refresh AI context',
    'common.adding': 'Adding…',
    'days.sun': 'Sun',
    'days.mon': 'Mon',
    'days.tue': 'Tue',
    'days.wed': 'Wed',
    'days.thu': 'Thu',
    'days.fri': 'Fri',
    'days.sat': 'Sat',

    // Points details modal
    'points.detailsTitle': 'Points Details & Settings',
    'points.detailsSubtitle': 'Manage your timezone and view points history',
    'points.timezoneSettings': 'Timezone Settings',
    'points.yourTimezone': 'Your Timezone',
    'points.timezoneNote':
      'Your daily points reset at midnight in your selected timezone. All points are still tracked in your history and contribute to weekly totals.',
    'points.history': 'Points History',
    'points.noHistory': 'No points history yet',
    'points.noHistoryHint': 'Complete tasks or projects to see your points history',
    'points.weeklyBreakdown': "This Week's Daily Breakdown",
    'points.noBreakdown': 'No daily breakdown available',
    'points.viewDetailsSettings': 'View Details & Settings',
    'points.today': '(Today)',

    // Progress report modal
    'report.title': 'Progress Plan',
    'report.intro':
      'Generate a styled progress plan with a profile of who you are, what drove your motivation, where your attention went, and a SWOT analysis—plus highlights you can share or frame for motivation!',
    'report.premiumUnlimited': 'Premium — unlimited reports',
    'report.standardQuota': 'Standard plan: {used} / {limit} reports this week',
    'report.nextAvailable': 'Next available:',
    'report.periodLabel': 'Report period',
    'report.period.weekly': 'Weekly',
    'report.period.weeklyDesc': 'Monday through Sunday of this week',
    'report.period.biMonthly': 'Bi-monthly (14 days)',
    'report.period.biMonthlyDesc': 'Rolling last 14 days',
    'report.period.monthly': 'Monthly',
    'report.period.monthlyDesc': 'Current calendar month',
    'report.limitReached': 'You have reached your weekly report limit.',
    'report.generateFailed': 'Failed to generate report',
    'report.downloadFailed': 'Could not download PDF. Please try again.',
    'report.coverIncluded': 'Custom GPT Image cover included in PDF',
    'report.swotIncluded': 'SWOT included ({strengths} strengths, {opportunities} opportunities)',
    'report.modulesHighlighted': '{count} Stack highlighted',
    'report.modulesHighlightedPlural': '{count} Stacks highlighted',
    'report.generating': 'Generating report…',
    'report.generate': 'Generate report',
    'report.preparingPdf': 'Preparing PDF…',
    'report.downloadPdf': 'Download PDF',
    'report.done': 'Done',
    'report.cancel': 'Cancel',
    'report.upgradePremium': 'Upgrade to Premium for unlimited reports',
    'report.generateProgressReport': 'Generate progress report',
    'report.quotaLimitMessage':
      'Standard accounts can generate 2 progress reports per calendar week. Upgrade to Premium for unlimited reports.',
  },
  es: {
    // Dashboard
    'nav.dashboard': 'Panel',
    'nav.home': 'Panel',
    'nav.modules': 'Stacks',
    'nav.calendar': 'Calendario',
    'nav.tasks': 'Hoy',
    'nav.advisors': 'Life Talk',
    'nav.insights': 'Perspectivas',
    'nav.connections': 'Relaciones',
    'nav.settings': 'Perfil',
    'nav.admin': 'Admin',
    'nav.profile': 'Perfil',
    'nav.signOut': 'Cerrar Sesión',
    'shell.goodMorning': 'Buenos días, {name}',
    'shell.goodAfternoon': 'Buenas tardes, {name}',
    'shell.goodEvening': 'Buenas noches, {name}',
    'shell.tagline': 'Construyamos la vida que quieres.',
    'shell.quote': 'La vida es corta. Construye la vida que realmente quieres vivir.',
    'glance.title': 'Hoy de un vistazo',
    'dashboard.myDashboard': 'Mi panel',
    'glance.todaysPlan': 'Plan de hoy',
    'glance.health': 'Salud',
    'glance.financial': 'Resumen financiero',
    'glance.upcoming': 'Próximo',
    'glance.topFocus': 'Enfoque principal',
    'glance.aiInsight': 'Idea de IA',
    'glance.tasksLeft': '{count} tareas restantes',
    'glance.noTasks': 'Aún no hay tareas abiertas.',
    'glance.addTasks': 'Agregar tareas →',
    'glance.noHealth': 'Conecta Fitness Tracker para ver sueño, pasos y preparación.',
    'glance.openFitness': 'Abrir Fitness Tracker →',
    'glance.noFinance': 'Conecta Budget Master para ver patrimonio, efectivo e inversiones.',
    'glance.openBudget': 'Abrir Budget Master →',
    'glance.noUpcoming': 'Aún no hay fechas próximas.',
    'timeline.heading': 'Próximas fechas',
    'timeline.empty':
      'Añade fechas de vencimiento en tareas o hitos en proyectos para ver lo que se acerca.',
    'timeline.addDatesCta': 'Abrir tareas',
    'timeline.badgeTask': 'Tarea',
    'timeline.badgeMilestone': 'Hito',
    'timeline.priorityHigh': 'Alta',
    'timeline.overdue': 'Atrasado',
    'timeline.missingDueDates': '{count} tareas abiertas no tienen fecha',
    'glance.viewCalendar': 'Ver calendario →',
    'glance.nextStep': 'Siguiente paso',
    'glance.keepGoing': 'Sigue adelante — estás progresando.',
    'glance.noFocus': 'Crea una meta o proyecto para ver tu enfoque principal.',
    'glance.addGoal': 'Agregar una meta →',
    'welcome.title': 'Bienvenido de vuelta',
    'welcome.subtitle': '¿Listo para abordar tus objetivos hoy?',

    // Dashboard sections
    'section.priorities': 'Prioridades',
    'section.goals': 'Objetivos',
    'section.projects': 'Proyectos',
    'section.habits': 'Hábitos',
    'section.tasks': 'Tareas',
    'section.aiAdvisor': 'Asesor IA',
    'section.categoryProgress': 'Progreso por Categoría',
    'section.recentAccomplishments': 'Logros Recientes',
    'section.education': 'Educación',

    // Priorities
    'priorities.title': 'Qué necesita tu atención ahora mismo',
    'priorities.addManual': 'Agregar Prioridad Manual',
    'priorities.addPriority': 'Agregar Prioridad',
    'priorities.aiRecommend': 'Recomendación IA',
    'priorities.completed': 'Completado',

    // Goals
    'goals.title': 'Objetivos y aspiraciones a largo plazo',
    'goals.addGoal': 'Agregar Objetivo',
    'goals.completed': 'Completado',
    'goals.noGoals': 'Aún no hay objetivos establecidos. ¡Crea tu primer objetivo para comenzar!',
    'goals.priority': 'Prioridad',
    'goals.priorityLevel': 'Nivel de Prioridad (1-5)',
    'goals.priorityScore': 'Puntuación de Prioridad (0-100)',
    'goals.current': 'Actual',
    'goals.target': 'Objetivo',

    // Projects
    'projects.title': 'Cosas medibles que realmente necesito lograr en mi vida ahora mismo',
    'projects.addProject': 'Agregar Proyecto',
    'projects.completed': 'Completado',
    'projects.categorize': 'Categorizar',
    'projects.viewDetails': 'Ver Detalles',
    'projects.pointsRemaining': 'puntos restantes',
    'projects.noProjects': 'Aún no hay proyectos. ¡Crea tu primer proyecto para comenzar!',

    // Habits
    'habits.title': 'Rutinas y comportamientos diarios',
    'habits.addHabit': 'Agregar Hábito',
    'habits.ideas': 'Ideas',
    'habits.completed': 'Completado',
    'habits.noHabits': 'Aún no hay hábitos establecidos. ¡Crea tu primer hábito para comenzar!',

    // Tasks
    'tasks.title': 'Tareas diarias y pendientes',
    'tasks.addTask': 'Agregar Tarea',
    'tasks.completed': 'Completado',
    'tasks.noTasks': 'Aún no hay tareas. ¡Crea tu primera tarea para comenzar!',

    // AI Advisor
    'aiAdvisor.title': 'Asesor IA',
    'aiAdvisor.description': 'ayúdame a organizar mi vida y hacer las cosas',
    'aiAdvisor.ready': '¡Listo para ayudar!',
    'aiAdvisor.prompt': 'Pregúntame cualquier cosa sobre tu estrategia para el día',
    'aiAdvisor.startChat': 'Iniciar Chat',

    // Task Advisor
    'taskAdvisor.title': 'Asesor de Tareas',
    'taskAdvisor.loading': 'Cargando recomendaciones...',
    'taskAdvisor.basedOn': 'Basado en proyectos de mayor prioridad',
    'taskAdvisor.refresh': 'Actualizar recomendaciones',
    'taskAdvisor.recommend': 'Obtener recomendaciones',
    'taskAdvisor.recommendPrompt':
      'Haz clic para generar recomendaciones de tareas con IA según tus proyectos.',
    'taskAdvisor.quickWin': 'Victoria Rápida',
    'taskAdvisor.highImpact': 'Alto Impacto',
    'taskAdvisor.strategic': 'Estratégico',
    'taskAdvisor.general': 'General',
    'taskAdvisor.addToTasks': 'Agregar a Tareas',
    'taskAdvisor.noRecommendations': 'No hay recomendaciones disponibles',

    // Category Progress
    'categoryProgress.title': 'Rastrea tu progreso en diferentes áreas de vida',
    'categoryProgress.category': 'Categoría',
    'categoryProgress.quickMoney': 'Dinero Rápido',
    'categoryProgress.health': 'Salud',
    'categoryProgress.relationships': 'Relaciones',
    'categoryProgress.career': 'Carrera',
    'categoryProgress.education': 'Educación',
    'categoryProgress.innovation': 'Innovación',
    'categoryProgress.other': 'Otro',

    // Recent Accomplishments
    'accomplishments.title': 'Logros Recientes',
    'accomplishments.description': 'Celebra tus victorias y logros recientes',

    // Education
    'education.title': 'Educación',
    'education.description': 'Aprendizaje y certificaciones',

    // Radial cards
    'radial.todayPoints': 'Puntos de Hoy',
    'radial.weeklyProgress': 'Puntos Ganados Esta Semana',
    'radial.habitStreak': 'Racha de Hábitos',
    'radial.strategicInsights': 'Insights Estratégicos',
    'radial.motivational.incredible':
      '🔥 ¡INCREÍBLE! ¡Estás arrasando hoy! ¡Mantén este impulso y empuja aún más alto! 🚀',
    'radial.motivational.excellent':
      '💪 ¡Excelente progreso! Hoy estás en racha. ¡Vamos por más de 500 puntos!',
    'radial.motivational.great':
      '🎯 ¡Gran impulso! Estás construyendo progreso serio. ¡Sigue atacando esos proyectos!',
    'radial.motivational.goodStart':
      '🌟 ¡Buen comienzo! Estás ganando momentum. ¡Vamos por más de 300 puntos hoy!',
    'radial.motivational.started':
      '🚀 ¡Has empezado! Cada punto cuenta. ¡Convirtamos esto en un día productivo!',
    'radial.dailyWeeklyPoints': 'Puntos Diarios y Semanales ({timezone})',
    'radial.analyzing': 'Analizando...',
    'radial.leading': 'Liderando',
    'radial.totalPoints': 'Total de Puntos',

    // Chat Interface
    'chat.title': 'Coach de Vida IA',
    'chat.subtitle': 'Tu asistente personal de IA para productividad y crecimiento',
    'chat.inputPlaceholder':
      'Pregúntame cualquier cosa sobre tus objetivos, hábitos o productividad...',
    'chat.quickActions.wakeUp': 'Despertar',
    'chat.quickActions.happyDay': 'Día Feliz',
    'chat.quickActions.checkIn': 'Registro',
    'chat.quickActions.wellnessUpdate': 'Actualización de Bienestar',
    'chat.quickActions.menuTitle': 'Indicaciones rápidas',
    'chat.wakeWord.label': 'Hey Lifestacks',
    'chat.wakeWord.hint':
      'Mantiene el micrófono escuchando "Hey Lifestacks" en esta pestaña. Desmarca para apagar el micrófono.',
    'chat.wakeWord.hintShort': 'mic activo — desmarca para apagar',
    'chat.wakeWord.enabledNote':
      'El micrófono escucha "Hey Lifestacks". Desmarca arriba para apagarlo.',
    'chat.wakeWord.unsupported': 'La activación por voz no es compatible con este navegador.',
    'chat.voiceSession.start': 'Hablar con el Asesor',
    'chat.voiceSession.stop': 'Apagar micrófono',
    'chat.voiceSession.listening': 'Micrófono activo — escuchando…',
    'chat.voiceSession.processing': 'Pensando…',
    'chat.voiceSession.speaking': 'El Asesor habla — puedes interrumpir',
    'chat.voiceSession.hint': 'Toca Apagar micrófono (✕) cuando termines de hablar',
    'chat.voiceSession.interruptHint': 'Toca aquí o habla para interrumpir',
    'chat.voiceSession.unsupported': 'La conversación por voz no es compatible con este navegador.',

    // Homepage
    'home.dashboard': 'Panel de Control',
    'home.signIn': 'Iniciar Sesión',
    'home.createAccount': 'Crear Cuenta',
    'home.goToDashboard': 'Ir al Panel',
    'home.tagline': 'Organiza tu vida, impulsado por IA.',
    'home.subtitle': 'Tus objetivos, hábitos y Stacks — organizados.',

    // Trial
    'trial.expired': 'Prueba Expirada',
    'trial.expiredMessage':
      'Tu prueba gratuita ha terminado. Actualiza para continuar usando Life Stacks.',
    'trial.upgradeNow': 'Actualizar Ahora',
    'trial.expiresToday': '¡La Prueba Expira Hoy!',
    'trial.expiresTomorrow': '¡La Prueba Expira Mañana!',
    'trial.expiresInDays': 'La Prueba Expira en {days} Días',
    'trial.upgradeMessage': 'Actualiza al Plan Estándar para mantener tu acceso y datos.',
    'trial.upgradePrice': `Actualizar - ${monthlyStandardDisplay}/mes`,
    'trial.active': 'Prueba Gratuita Activa',
    'trial.daysRemaining': 'Te quedan {days} días en tu prueba gratuita.',

    // Points
    'points.daily': 'Puntos Diarios',
    'points.weekly': 'Puntos Semanales',
    'points.dailyBreakdown': 'Desglose Diario',
    'points.noData': 'No hay datos disponibles',

    // AI Messages
    'ai.readyToMakeTodayCount':
      '🎯 ¿Listo para hacer que hoy cuente? ¡Elige un proyecto y comienza a generar impulso!',
    'ai.noInsightsAvailable': 'No hay perspectivas disponibles',

    // Navigation
    'nav.import': 'Importar',
    'nav.privacyPolicy': 'Política de Privacidad',

    // Empty States
    'empty.noPriorities': 'No hay prioridades establecidas, genera recomendaciones de IA...',
    'empty.generateAI': 'Generar IA',
    'empty.viewDeleted': 'Ver Eliminados',
    'empty.noCategories': 'Aún no hay categorías... ¡agrega tu primera categoría para comenzar!',
    'empty.noHabits': 'Aún no hay hábitos... ¡agrega tu primer hábito para comenzar!',
    'empty.importDefaultHabits': 'Importar Hábitos Predeterminados',
    'empty.noEducation':
      'Aún no hay elementos de educación... ¡agrega tu primer elemento de educación para comenzar!',
    'empty.importDefaultEducation': 'Importar Elementos de Educación Predeterminados',

    // Actions
    'actions.doubleClickToCascade': 'Doble clic para cascada',
    'actions.addGoal': 'Agregar Objetivo',

    // Modules/Stacks
    'modules.title': 'Stacks',
    'modules.subtitle': 'Herramientas poderosas de productividad y utilidades de negocio',
    'modules.searchPlaceholder': 'Buscar Stacks...',
    'modules.needFilter': 'Lo que necesito ahora',
    'modules.need.all': 'Cualquier necesidad',
    'modules.need.find-direction': 'Encontrar rumbo',
    'modules.need.handle-money': 'Ordenar dinero',
    'modules.need.get-healthier': 'Cuidar mi cuerpo',
    'modules.need.stay-on-track': 'Seguir el rumbo',
    'modules.need.connect': 'Conectar',
    'modules.need.feel-lighter': 'Sentirme más ligero',
    'modules.need.write-reflect': 'Escribir y reflexionar',
    'modules.need.see-progress': 'Ver mi progreso',
    'modules.backToDashboard': 'Volver al Panel',
    'modules.loading': 'Cargando Stacks...',
    'modules.activeSection': 'Stacks activos',
    'modules.activeSectionHint': 'Stacks que estás usando actualmente',
    'modules.availableSection': 'Stacks disponibles',
    'modules.availableSectionHint':
      'Instala nuevos Stacks como herramientas para completar tus proyectos y alcanzar tus metas.',
    'modules.searchResults': 'Resultados de búsqueda',
    'modules.searchResultsHint': 'Los Stacks más relevantes primero',
    'modules.open': 'Abrir',
    'modules.install': 'Instalar',
    'modules.installing': 'Instalando...',
    'modules.lastUsed': 'Último uso:',
    'modules.never': 'Nunca',
    'modules.features': 'Características:',
    'modules.featureCount': '{count} características',
    'modules.noResults': 'No se encontraron Stacks',
    'modules.noResultsHint': 'Prueba ajustar tu búsqueda o criterios de filtro',
    'modules.noSearchResultsHint':
      'Prueba otras palabras clave — la búsqueda abarca todos los Stacks y para qué sirven.',
    'modules.category.All': 'Todos',
    'modules.category.Finance': 'Finanzas',
    'modules.category.Productivity': 'Productividad',
    'modules.category.Health': 'Salud',
    'modules.category.Social': 'Social',
    'modules.category.Education': 'Educación',
    'modules.category.Analytics': 'Analítica',
    'modules.category.Wellness': 'Bienestar',
    'modules.status.available': 'Disponible',
    'modules.status.installed': 'Instalado',
    'modules.status.premium': 'Premium',

    // Profile
    'profile.title': 'Tu Perfil',
    'profile.subtitle': 'Administra tu cuenta y ve tus estadísticas de productividad',
    'profile.accountInfo': 'Información de Cuenta',
    'profile.productivityStats': 'Tus Estadísticas de Productividad',
    'profile.statsSubtitle': 'Rastrea tu progreso y logros',
    'profile.totalGoals': 'Total de Objetivos',
    'profile.totalTasks': 'Total de Tareas',
    'profile.completed': 'Completado',
    'profile.totalPoints': 'Total de Puntos',
    'profile.quickActions': 'Acciones Rápidas',
    'profile.quickActionsSubtitle': 'Administra tu sistema de productividad',
    'profile.goToDashboard': 'Ir al Panel',
    'profile.lifeHacks': 'Stacks',
    'profile.signOut': 'Cerrar Sesión',

    // Rewards & Self-Care
    'rewards.title': 'Recompensas y Autocuidado',
    'rewards.subtitle': 'Intercambia tus puntos por recompensas y rastrea tu progreso',
    'rewards.availablePoints': 'Puntos Disponibles',
    'rewards.totalEarned': 'Total Ganado',
    'rewards.redeemed': 'Canjeado',
    'rewards.availableRewards': 'Recompensas Disponibles',
    'rewards.partnerRewards': 'Recompensas de Socios',
    'rewards.redeemedRewards': 'Recompensas Canjeadas',
    'rewards.redeem': 'Canjear',
    'rewards.add': 'Agregar',
    'rewards.edit': 'Editar',
    'rewards.delete': 'Eliminar',
    'rewards.createCustom': 'Crear Recompensa Personalizada',
    'rewards.noRewards': 'Aún no hay recompensas canjeadas',
    'rewards.noRewardsSubtitle':
      'Canjea recompensas de la pestaña Recompensas Disponibles para verlas aquí',

    // Trophies
    'trophies.dailySelfAwareness': 'Autoconciencia Diaria',
    'trophies.dailySelfAwarenessSubtitle': 'Trofeos Ganados por Inicio de Sesión y Revisión Diaria',
    'trophies.habitMastery': 'Maestría de Hábitos',
    'trophies.habitMasterySubtitle': 'Trofeos ganados por completaciones acumulativas de hábitos',
    'trophies.currentStreak': 'Racha Actual',
    'trophies.longestStreak': 'Racha Más Larga',
    'trophies.totalSignIns': 'Total de Inicios de Sesión',
    'trophies.totalCompletions': 'Total de Completaciones de Hábitos',
    'trophies.nextTrophy': 'Siguiente:',
    'trophies.earnedTrophies': 'Trofeos Ganados',
    'trophies.upcomingTrophies': 'Trofeos Próximos',
    'trophies.earnedAt': 'Ganado en',
    'trophies.completions': 'completaciones',

    // Form fields
    'form.email': 'Correo Electrónico',
    'form.password': 'Contraseña',
    'form.fullName': 'Nombre Completo',
    'form.enterEmail': 'Ingresa tu correo electrónico',
    'form.enterPassword': 'Ingresa tu contraseña',
    'form.enterName': 'Ingresa tu nombre completo',
    'form.signIn': 'Iniciar Sesión',
    'form.subscribe': `Suscribirse - ${monthlyStandardDisplay}/mes`,
    'form.signingIn': 'Iniciando Sesión...',
    'form.processing': 'Procesando...',
    'form.explorePlans': 'O explorar otros planes →',

    // Common
    'common.loading': 'Cargando...',
    'common.error': 'Error',
    'common.success': 'Éxito',
    'common.save': 'Guardar',
    'common.cancel': 'Cancelar',
    'common.delete': 'Eliminar',
    'common.edit': 'Editar',
    'common.add': 'Agregar',
    'common.view': 'Ver',
    'common.stacks': 'Pilas',
    'common.close': 'Cerrar',
    'common.back': 'Atrás',
    'common.next': 'Siguiente',
    'common.previous': 'Anterior',
    'common.yes': 'Sí',
    'common.no': 'No',
    'common.ok': 'OK',
    'common.active': 'Activo',
    'common.hideStacks': 'Ocultar pilas',
    'common.all': 'Todo',
    'common.item': 'Elemento',
    'common.showLess': 'Mostrar menos',
    'common.analyzing': 'Analizando...',
    'common.taskAdded': '¡Tarea agregada con éxito!',
    'common.taskAddFailed': 'Error al agregar la tarea',
    'common.projectTitleRequired': 'Por favor ingresa un título de proyecto',
    'common.categoryRequired': 'Por favor selecciona una categoría',
    'common.projectCreated': '¡Proyecto creado con éxito!',
    'common.projectCreateFailed': 'Error al crear el proyecto. Inténtalo de nuevo.',
    'common.taskTitleRequired': 'Por favor ingresa un título de tarea',
    'common.projectRequiredForTask': 'Por favor selecciona un proyecto para esta tarea',
    'common.taskCreated': '¡Tarea creada con éxito!',
    'common.taskCreateFailed': 'Error al crear la tarea. Inténtalo de nuevo.',
    'common.projectDeleted': '¡Proyecto eliminado con éxito!',
    'common.goalDeleted': '¡Objetivo eliminado con éxito!',
    'common.taskDeleted': '¡Tarea eliminada con éxito!',
    'common.noWeekAvailable': 'No hay semana disponible. Crea una semana primero.',
    'common.categorizationTimeout': 'La categorización expiró. Inténtalo de nuevo.',
    'common.goalAdded': '¡Objetivo agregado al panel!',
    'common.goalAddFailed': 'Error al agregar el objetivo al panel',
    'common.dismissFailed': 'Error al descartar la recomendación',
    'common.signOutFailed': 'Error al cerrar sesión. Inténtalo de nuevo.',
    'common.aiContextRefreshFailed': 'Error al actualizar el contexto de IA',
    'common.adding': 'Agregando…',
    'days.sun': 'Dom',
    'days.mon': 'Lun',
    'days.tue': 'Mar',
    'days.wed': 'Mié',
    'days.thu': 'Jue',
    'days.fri': 'Vie',
    'days.sat': 'Sáb',

    // Points details modal
    'points.detailsTitle': 'Detalles de Puntos y Configuración',
    'points.detailsSubtitle': 'Administra tu zona horaria y ve el historial de puntos',
    'points.timezoneSettings': 'Configuración de Zona Horaria',
    'points.yourTimezone': 'Tu Zona Horaria',
    'points.timezoneNote':
      'Tus puntos diarios se reinician a medianoche en tu zona horaria seleccionada. Todos los puntos se registran en tu historial y contribuyen a los totales semanales.',
    'points.history': 'Historial de Puntos',
    'points.noHistory': 'Aún no hay historial de puntos',
    'points.noHistoryHint': 'Completa tareas o proyectos para ver tu historial de puntos',
    'points.weeklyBreakdown': 'Desglose Diario de Esta Semana',
    'points.noBreakdown': 'No hay desglose diario disponible',
    'points.viewDetailsSettings': 'Ver Detalles y Configuración',
    'points.today': '(Hoy)',

    // Progress report modal
    'report.title': 'Plan de Progreso',
    'report.intro':
      'Genera un plan de progreso con un perfil de quién eres, qué impulsó tu motivación, dónde pusiste tu atención y un análisis FODA—¡más destacados que puedes compartir o enmarcar para motivarte!',
    'report.premiumUnlimited': 'Premium — informes ilimitados',
    'report.standardQuota': 'Plan estándar: {used} / {limit} informes esta semana',
    'report.nextAvailable': 'Próximo disponible:',
    'report.periodLabel': 'Período del informe',
    'report.period.weekly': 'Semanal',
    'report.period.weeklyDesc': 'De lunes a domingo de esta semana',
    'report.period.biMonthly': 'Quincenal (14 días)',
    'report.period.biMonthlyDesc': 'Últimos 14 días',
    'report.period.monthly': 'Mensual',
    'report.period.monthlyDesc': 'Mes calendario actual',
    'report.limitReached': 'Has alcanzado tu límite semanal de informes.',
    'report.generateFailed': 'Error al generar el informe',
    'report.downloadFailed': 'No se pudo descargar el PDF. Inténtalo de nuevo.',
    'report.coverIncluded': 'Portada personalizada GPT Image incluida en el PDF',
    'report.swotIncluded': 'FODA incluido ({strengths} fortalezas, {opportunities} oportunidades)',
    'report.modulesHighlighted': '{count} Stack destacado',
    'report.modulesHighlightedPlural': '{count} Stacks destacados',
    'report.generating': 'Generando informe…',
    'report.generate': 'Generar informe',
    'report.preparingPdf': 'Preparando PDF…',
    'report.downloadPdf': 'Descargar PDF',
    'report.done': 'Listo',
    'report.cancel': 'Cancelar',
    'report.upgradePremium': 'Actualiza a Premium para informes ilimitados',
    'report.generateProgressReport': 'Generar informe de progreso',
    'report.quotaLimitMessage':
      'Las cuentas estándar pueden generar 2 informes de progreso por semana calendario. Actualiza a Premium para informes ilimitados.',
  },
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>('en')

  // Load language from localStorage on mount
  useEffect(() => {
    const savedLanguage = localStorage.getItem('language') as Language
    if (savedLanguage && (savedLanguage === 'en' || savedLanguage === 'es')) {
      setLanguage(savedLanguage)
    }
  }, [])

  // Save language to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('language', language)
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language
      document.cookie = `language=${language};path=/;max-age=31536000;SameSite=Lax`
    }
  }, [language])

  const t = (key: string, params?: Record<string, any>): string => {
    let translation =
      translations[language][key as keyof (typeof translations)[typeof language]] || key

    if (params) {
      Object.keys(params).forEach((paramKey) => {
        translation = translation.replace(`{${paramKey}}`, params[paramKey])
      })
    }

    return translation
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}
