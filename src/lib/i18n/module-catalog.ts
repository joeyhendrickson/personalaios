import type { Language } from '@/contexts/language-context'

export type ModuleCatalogEntry = {
  title: string
  description: string
  features: string[]
}

const catalog: Record<string, Record<Language, ModuleCatalogEntry>> = {
  'day-trader': {
    en: {
      title: 'Market Advisor',
      description:
        'Advanced stock analysis and trading pattern detection with AI-powered insights.',
      features: ['Stock Analysis', 'Pattern Detection', 'AI Predictions', 'Risk Management'],
    },
    es: {
      title: 'Asesor de Mercado',
      description:
        'Análisis avanzado de acciones y detección de patrones de trading con insights impulsados por IA.',
      features: [
        'Análisis de acciones',
        'Detección de patrones',
        'Predicciones con IA',
        'Gestión de riesgo',
      ],
    },
  },
  'revenue-streamer': {
    en: {
      title: 'Revenue Streamer',
      description:
        'Stream-of-consciousness writing about every way you could make money — AI finds branches, scores difficulty and upside, builds a Gantt roadmap, and syncs to your dashboard.',
      features: [
        'Income stream mapping',
        'AI revenue branches',
        'Difficulty & probability radials',
        'Top stream recommendation',
        'Gantt revenue roadmap',
        'PDF action plan',
        'Dashboard sync',
      ],
    },
    es: {
      title: 'Revenue Streamer',
      description:
        'Escritura de flujo sobre todas las formas en que podrías ganar dinero: la IA encuentra ramas, puntúa dificultad y potencial, arma un roadmap Gantt y lo sincroniza con tu panel.',
      features: [
        'Mapa de flujos de ingreso',
        'Ramas de ingresos con IA',
        'Radiales de dificultad y probabilidad',
        'Recomendación principal',
        'Roadmap de ingresos Gantt',
        'Plan de acción en PDF',
        'Sincronización con el panel',
      ],
    },
  },
  'budget-optimizer': {
    en: {
      title: 'Budget Master',
      description:
        'Budget, income, and spending visibility, analysis, optimization, and recommendations',
      features: ['Expense Tracking', 'Budget Analysis', 'Savings Goals', 'Investment Advice'],
    },
    es: {
      title: 'Maestro de Presupuesto',
      description:
        'Visibilidad, análisis, optimización y recomendaciones de presupuesto, ingresos y gastos',
      features: [
        'Seguimiento de gastos',
        'Análisis de presupuesto',
        'Metas de ahorro',
        'Asesoría de inversión',
      ],
    },
  },
  'grocery-optimizer': {
    en: {
      title: 'Grocery Store Optimizer',
      description: 'AI-powered grocery receipt analysis and cost optimization recommendations.',
      features: [
        'Receipt Analysis',
        'Cost Comparison',
        'Store Recommendations',
        'Savings Optimization',
      ],
    },
    es: {
      title: 'Optimizador de Supermercado',
      description:
        'Análisis de recibos de compras y recomendaciones de optimización de costos con IA.',
      features: [
        'Análisis de recibos',
        'Comparación de costos',
        'Recomendaciones de tiendas',
        'Optimización de ahorro',
      ],
    },
  },
  'ai-coach': {
    en: {
      title: 'Life Coach',
      description: 'Personal AI coach for goal setting, motivation, and life optimization.',
      features: ['Goal Setting', 'Motivation', 'Habit Tracking', 'Progress Analysis'],
    },
    es: {
      title: 'Coach de Vida',
      description: 'Coach personal con IA para metas, motivación y optimización de vida.',
      features: [
        'Establecimiento de metas',
        'Motivación',
        'Seguimiento de hábitos',
        'Análisis de progreso',
      ],
    },
  },
  'fitness-tracker': {
    en: {
      title: 'Fitness Tracker',
      description:
        'Comprehensive fitness tracking with recommended workout and nutrition plan based on your daily biometrics, energy level, and stress level',
      features: ['Workout Plans', 'Progress Tracking', 'Nutrition Analysis', 'Recovery Monitoring'],
    },
    es: {
      title: 'Rastreador de Fitness',
      description:
        'Seguimiento integral de fitness con planes de entrenamiento y nutrición según tus biométricos diarios, energía y estrés',
      features: [
        'Planes de entrenamiento',
        'Seguimiento de progreso',
        'Análisis nutricional',
        'Monitoreo de recuperación',
      ],
    },
  },
  'relationship-manager': {
    en: {
      title: 'Relationship Manager',
      description:
        'Consider how current friendships align with your goals, projects, tasks, and gain ideas for greater outreach and connection into your relationships',
      features: [
        'Contact Management',
        'Interaction Tracking',
        'Reminder System',
        'Relationship Insights',
      ],
    },
    es: {
      title: 'Gestor de Relaciones',
      description:
        'Evalúa cómo tus amistades se alinean con tus metas, proyectos y tareas, y obtén ideas para fortalecer tus conexiones',
      features: [
        'Gestión de contactos',
        'Seguimiento de interacciones',
        'Sistema de recordatorios',
        'Insights de relaciones',
      ],
    },
  },
  'dating-manager': {
    en: {
      title: 'Dating Management',
      description:
        'Evaluate potential partners based on the life you are stacking and building — comparative analysis and date ideas to support your relationship alignment',
      features: [
        'Partner Criteria from Your Goals',
        'Prospect Cards & AI Evaluation',
        'Photo & Connection Analysis',
        'Date Idea Recommendations',
      ],
    },
    es: {
      title: 'Gestión de Citas',
      description:
        'Evalúa posibles parejas según la vida que estás construyendo — análisis comparativo e ideas de citas alineadas con tus metas',
      features: [
        'Criterios de pareja según tus metas',
        'Tarjetas de prospectos y evaluación con IA',
        'Análisis de fotos y conexión',
        'Recomendaciones de citas',
      ],
    },
  },
  'calendar-ai': {
    en: {
      title: 'Lifestacks Calendar',
      description:
        'Connect Google Calendar and give LifeStacks a slot to schedule critical tasks and habits you select',
      features: [
        'Google Calendar sync',
        'AI scheduling',
        'Editable time slots',
        'Recurring habits',
      ],
    },
    es: {
      title: 'Calendario Lifestacks',
      description:
        'Conecta Google Calendar y deja que LifeStacks programe tareas críticas y hábitos que elijas',
      features: [
        'Sincronización con Google Calendar',
        'Programación con IA',
        'Horarios editables',
        'Hábitos recurrentes',
      ],
    },
  },
  'analytics-dashboard': {
    en: {
      title: 'Productivity Analyst',
      description: 'Comprehensive view of your LifeStacks metrics.',
      features: ['Data Visualization', 'Trend Analysis', 'Predictive Insights', 'Custom Reports'],
    },
    es: {
      title: 'Analista de Productividad',
      description: 'Vista integral de tus métricas de LifeStacks.',
      features: [
        'Visualización de datos',
        'Análisis de tendencias',
        'Insights predictivos',
        'Informes personalizados',
      ],
    },
  },
  'focus-enhancer': {
    en: {
      title: 'Focus Enhancer',
      description:
        'Accountability and therapeutic conversations to advise how your phone app time matches up with your life goals',
      features: [
        'Screen Time Analysis',
        'Therapeutic Conversations',
        'Digital Wellness',
        'Habit Building',
      ],
    },
    es: {
      title: 'Mejora de Enfoque',
      description:
        'Conversaciones terapéuticas y de responsabilidad sobre cómo el tiempo en apps coincide con tus metas de vida',
      features: [
        'Análisis de tiempo en pantalla',
        'Conversaciones terapéuticas',
        'Bienestar digital',
        'Construcción de hábitos',
      ],
    },
  },
  'dream-catcher': {
    en: {
      title: 'Dream Catcher',
      description:
        'A conversational, personal assessment to discover your desires, dreams, create your vision, and generate actionable goals you can move towards.',
      features: [
        'Personality Assessment',
        'Personal Discovery',
        'Dream Identification',
        'Vision Creation',
        'Goal Generation',
      ],
    },
    es: {
      title: 'Atrapador de Sueños',
      description:
        'Evaluación personal conversacional para descubrir deseos, sueños, crear tu visión y generar metas accionables.',
      features: [
        'Evaluación de personalidad',
        'Descubrimiento personal',
        'Identificación de sueños',
        'Creación de visión',
        'Generación de metas',
      ],
    },
  },
  'narrative-integration': {
    en: {
      title: 'I Am Present',
      description: 'Make peace with the past and reduce blocks to your productivity and wellbeing',
      features: [
        'State Check',
        'Safety Gate',
        'Event Inventory',
        'Rumination Detection',
        'Meaning-making',
        'Present Grounding',
        'Future Reorientation',
        'Closure Summary',
      ],
    },
    es: {
      title: 'Estoy Presente',
      description: 'Haz las paces con el pasado y reduce bloqueos a tu productividad y bienestar',
      features: [
        'Chequeo de estado',
        'Puerta de seguridad',
        'Inventario de eventos',
        'Detección de rumiación',
        'Creación de significado',
        'Anclaje al presente',
        'Reorientación futura',
        'Resumen de cierre',
      ],
    },
  },
  'rewards-self-care': {
    en: {
      title: 'Rewards & Self-Care',
      description:
        'Trade your points in for the personal rewards you determine that enhance your enjoyment and self-care',
      features: [
        'Points balance',
        'Available rewards',
        'Partner rewards',
        'Redeemed history',
        'Custom milestones',
      ],
    },
    es: {
      title: 'Recompensas y Autocuidado',
      description:
        'Canjea tus puntos por recompensas personales que mejoren tu disfrute y autocuidado',
      features: [
        'Saldo de puntos',
        'Recompensas disponibles',
        'Recompensas de socios',
        'Historial canjeado',
        'Hitos personalizados',
      ],
    },
  },
  'gratitude-journal': {
    en: {
      title: 'Gratitude Journal',
      description:
        'Nightly challenge to write 3 things you are thankful for. Build a gratitude habit, track streaks, and earn points.',
      features: [
        'Nightly Challenge',
        'Streak Tracking',
        'Mood Rating',
        'Reflections',
        'Points Rewards',
        'AI Context Integration',
      ],
    },
    es: {
      title: 'Diario de Gratitud',
      description:
        'Reto nocturno para escribir 3 cosas por las que estás agradecido. Construye el hábito, rastrea rachas y gana puntos.',
      features: [
        'Reto nocturno',
        'Seguimiento de rachas',
        'Calificación de ánimo',
        'Reflexiones',
        'Recompensas de puntos',
        'Integración con contexto de IA',
      ],
    },
  },
  'about-me': {
    en: {
      title: 'About Me',
      description:
        'Upload writings, blogs, resumes, website copy, and social exports. They stay saved, and you can generate a personality summary — including zodiac if a birthdate or sign appears.',
      features: [
        'Saved life archive',
        'Upload list that persists',
        'Personality summary',
        'Attributes and zodiac',
        'Understanding meter',
        'Advisor personality RAG',
      ],
    },
    es: {
      title: 'Sobre Mí',
      description:
        'Sube escritos, blogs, currículums, texto de tu web y exportaciones sociales. Se guardan, y puedes generar un resumen de personalidad — incluido el zodiaco si aparece una fecha de nacimiento o signo.',
      features: [
        'Archivo de vida guardado',
        'Lista de archivos persistente',
        'Resumen de personalidad',
        'Atributos y zodiaco',
        'Medidor de comprensión',
        'RAG de personalidad para el Asesor',
      ],
    },
  },
  'resume-builder': {
    en: {
      title: 'Resume Builder',
      description:
        'Upload up to ten resume versions, paste a job description, and generate an ATS-aware resume tuned for interviews — then download a PDF.',
      features: [
        'Up to 10 resume copies',
        'Job description targeting',
        'ATS keyword alignment',
        'Recruiter strategy notes',
        'Interview hooks',
        'PDF download',
        'Word download',
      ],
    },
    es: {
      title: 'Constructor de Currículum',
      description:
        'Sube hasta diez versiones de tu currículum, pega la descripción del puesto y genera un CV optimizado para entrevistas — luego descarga un PDF.',
      features: [
        'Hasta 10 copias de currículum',
        'Enfoque por descripción del puesto',
        'Palabras clave ATS',
        'Notas de estrategia para reclutadores',
        'Ganchos para entrevistas',
        'Descarga en PDF',
        'Descarga en Word',
      ],
    },
  },
  'write-in-my-voice': {
    en: {
      title: 'Write In My Voice',
      description:
        'Upload your past writing and generate new content — blogs, social posts, emails, and books — in your authentic personal voice.',
      features: [
        'Writing Sample Upload',
        'Voice Analysis',
        'Blog & Social Drafts',
        'Email & Book Excerpts',
        'Cross-Module Context',
        'RAG Voice Corpus',
      ],
    },
    es: {
      title: 'Escribe Con Mi Voz',
      description:
        'Sube tu escritura previa y genera contenido nuevo — blogs, redes sociales, correos y libros — con tu voz personal auténtica.',
      features: [
        'Subida de muestras',
        'Análisis de voz',
        'Borradores de blog y redes',
        'Correos y extractos de libros',
        'Contexto entre módulos',
        'Corpus RAG de voz',
      ],
    },
  },
  'sobriety-tracker': {
    en: {
      title: 'Sobriety Tracker',
      description:
        'Log drinking honestly, reinforce the 12 steps, calculate money saved, and see how the days after drinking show up in Fitness Stats and Budget Master.',
      features: [
        'Daily sober check-in',
        '12 Step principles',
        'Savings calculator',
        'After-drink fitness stats',
        'Decision journal',
        'Badges and points',
        'Budget Master bar scan',
        'I Am Present rumination link',
      ],
    },
    es: {
      title: 'Seguimiento de Sobriedad',
      description:
        'Registra el consumo con honestidad, refuerza los 12 pasos, calcula el dinero ahorrado y mira cómo los días posteriores aparecen en Fitness y Presupuesto.',
      features: [
        'Check-in diario de sobriedad',
        'Principios de los 12 pasos',
        'Calculadora de ahorro',
        'Estadísticas de fitness después de beber',
        'Diario de decisiones',
        'Insignias y puntos',
        'Análisis de bares en Presupuesto',
        'Enlace a Estoy Presente',
      ],
    },
  },
  'demon-slayer': {
    en: {
      title: 'Demon Slayer',
      description:
        'When you have been quiet or off track: validate past wins, name triggers and self-sabotage, recall your vision, route to rumination stacks, and re-commit habits through fears to actions.',
      features: [
        'Inactivity-aware welcome',
        'Historic LifeStacks validation',
        'Gap & trigger mapping',
        'Self-sabotage decode',
        'Dream Catcher vision recall',
        'Rumination stack routing',
        'Fears to Action re-commit',
      ],
    },
    es: {
      title: 'Cazador de Demonios',
      description:
        'Cuando llevas tiempo ausente o fuera de rumbo: valida victorias pasadas, nombra detonantes y auto-sabotaje, recupera tu visión, deriva a pilas de rumiación y recompromete hábitos con miedos a acciones.',
      features: [
        'Bienvenida según inactividad',
        'Validación con datos de LifeStacks',
        'Mapa de brecha y detonantes',
        'Decodificar auto-sabotaje',
        'Recuperar visión (Dream Catcher)',
        'Ruta a rumiación',
        'Recompromiso miedos a acciones',
      ],
    },
  },
  'fears-to-action': {
    en: {
      title: 'Fears to Action Method',
      description:
        'Inventory your fears, name the worst and best cases, list what you can control, and turn the ranked actions into tasks, projects, or fires.',
      features: [
        'Fear inventory',
        'Worst and best cases',
        'Controllable actions',
        'Impact ranking',
        'Tasks, projects, and fires',
        'Goal alignment',
        'Saved context for the Advisor',
      ],
    },
    es: {
      title: 'Método Miedos a Acción',
      description:
        'Inventaria tus miedos, nombra el peor y el mejor caso, lista lo que puedes controlar y convierte las acciones priorizadas en tareas, proyectos o emergencias.',
      features: [
        'Inventario de miedos',
        'Peor y mejor caso',
        'Acciones controlables',
        'Prioridad por impacto',
        'Tareas, proyectos y emergencias',
        'Alineación con metas',
        'Contexto guardado para el Asesor',
      ],
    },
  },
  'email-alerts': {
    en: {
      title: 'Email Alerts',
      description:
        'Daily emails that pull you back into LifeStacks — morning work, evening wrap, night wind-down, a week-spark image, and a mid-day challenge based on your real goals, calendar, and energy.',
      features: [
        'Morning start',
        'Evening wrap',
        'Night wind-down',
        'Week-spark images',
        'Accountability partners',
      ],
    },
    es: {
      title: 'Alertas por correo',
      description:
        'Correos diarios que te devuelven a LifeStacks: inicio de mañana, cierre de tarde, descanso nocturno, una imagen de la semana y un reto a mediodía con tus metas, calendario y energía reales.',
      features: [
        'Inicio de mañana',
        'Cierre de tarde',
        'Descanso nocturno',
        'Imágenes de la semana',
        'Socios de responsabilidad',
      ],
    },
  },
}

export function getModuleCatalogEntry(
  moduleId: string,
  language: Language
): ModuleCatalogEntry | null {
  const entry = catalog[moduleId]
  if (!entry) return null
  return entry[language] ?? entry.en
}

export function localizeModule<
  T extends { id: string; title: string; description: string; features: string[] },
>(module: T, language: Language): T {
  const localized = getModuleCatalogEntry(module.id, language)
  if (!localized) return module
  return { ...module, ...localized }
}
