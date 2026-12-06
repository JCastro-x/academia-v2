/**
 * Pure functions for task statistics and rhythm calculations.
 * No React, no Supabase, just math and date utilities.
 * Testable with Vitest without mounting anything.
 * 
 * Ported from Ritmo (js/taskStats.js + js/dateUtils.js)
 * Adapted to Academia v2 data model and conventions.
 */

// ============================================================
// DATE UTILITIES (ported from dateUtils.js)
// ============================================================

/**
 * Clamp a number between min and max values.
 * @param {number} n - Number to clamp
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @returns {number} Clamped value
 */
export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

/**
 * Parse a date string in YYYY-MM-DD format as a LOCAL date.
 * Avoids UTC interpretation that causes timezone-related off-by-one errors.
 * JavaScript's new Date("YYYY-MM-DD") interprets as UTC midnight, which can
 * shift the date by one day in negative UTC zones. This function instead
 * constructs the date directly in local time.
 * @param {string} dateStr - Date string in YYYY-MM-DD format
 * @returns {Date} Date object in local time (midnight)
 */
function parseLocalDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/**
 * Parse a date string or Date object to a Date.
 * @param {string|Date} str - Date string in YYYY-MM-DD format or Date object
 * @returns {Date|null} Parsed Date or null if invalid
 */
export function parseDate(str) {
  if (!str) return null
  if (str instanceof Date) {
    return new Date(str.getFullYear(), str.getMonth(), str.getDate())
  }
  const value = String(str).trim()
  if (/^-?\d{4}-\d{2}-\d{2}$/.test(value)) {
    return parseLocalDate(value)
  }
  const parsed = new Date(value)
  return isNaN(parsed.getTime()) ? null : parsed
}

/**
 * Format a Date to YYYY-MM-DD string.
 * @param {Date} d - Date to format
 * @returns {string} Formatted date string
 */
export function formatDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Get today's date as YYYY-MM-DD string.
 * @returns {string} Today's date in YYYY-MM-DD format
 */
export function todayStr() {
  return formatDate(new Date())
}

/**
 * Calculate the difference in days between two dates.
 * @param {Date|string} a - First date
 * @param {Date|string} b - Second date
 * @returns {number} Difference in days (b - a)
 */
export function diffDays(a, b) {
  const dateA = parseDate(a)
  const dateB = parseDate(b)
  if (!dateA || !dateB) return 0
  return Math.round((dateB - dateA) / 86400000)
}

/**
 * Truncate a timestamp to date only (YYYY-MM-DD).
 * Used to convert timestamptz to pure date for calculations.
 * @param {string} timestamp - ISO timestamp string
 * @returns {string} Date in YYYY-MM-DD format
 */
export function truncateToDate(timestamp) {
  if (!timestamp) return todayStr()
  const value = String(timestamp).trim()
  if (/^-?\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(timestamp)
  return formatDate(date)
}

// ============================================================
// WORK DAY UTILITIES (adapted to Academia v2 convention)
// ============================================================

/**
 * Convert JavaScript Date.getDay() to Academia v2 convention.
 * 
 * CONVENTION MAPPING:
 * - JavaScript Date.getDay(): 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday
 * - Academia v2 work_days: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, 7=Sunday
 * 
 * Example: Monday -> JS returns 1, Academia v2 expects 1 (no change)
 *          Sunday -> JS returns 0, Academia v2 expects 7 (conversion needed)
 *
 * This is the ONLY place where JS getDay() values are converted to the
 * Academia v2 work_days convention (1=Monday...7=Sunday). All other code
 * must use this function (or work directly with work_days values).
 * @param {number} jsDay - Day from Date.getDay() (0-6)
 * @returns {number} Day in Academia v2 convention (1-7)
 */
export function jsDayToAcademiaDay(jsDay) {
  return jsDay === 0 ? 7 : jsDay
}

/**
 * Count work days between two dates based on work_days array.
 * @param {string} startStr - Start date in YYYY-MM-DD format
 * @param {string} endStr - End date in YYYY-MM-DD format
 * @param {number[]} workDays - Array of work days in Academia v2 convention (1=Monday...7=Sunday)
 * @returns {number} Count of work days (minimum 1)
 */
export function countWorkDays(startStr, endStr, workDays) {
  const start = parseDate(startStr)
  const end = parseDate(endStr)
  if (!start || !end || !workDays || workDays.length === 0) return 0
  
  let count = 0
  const current = new Date(start)
  
  while (current <= end) {
    const academiaDay = jsDayToAcademiaDay(current.getDay())
    if (workDays.includes(academiaDay)) {
      count++
    }
    current.setDate(current.getDate() + 1)
  }
  
  return Math.max(1, count)
}

// ============================================================
// BASE TIME STATISTICS
// ============================================================

/**
 * Calculate base time statistics for a task.
 * @param {string} startStr - Start date in YYYY-MM-DD format (created_at truncated)
 * @param {string} endStr - End date in YYYY-MM-DD format (due truncated)
 * @param {string} [todayOverride] - Optional YYYY-MM-DD to use as "today" (testing)
 * @returns {Object} Time statistics including daysTotal, timePercent, notStarted, isOverdue, etc.
 */
export function baseTimeStats(startStr, endStr, todayOverride) {
  const start = parseDate(startStr)
  const end = parseDate(endStr)
  const today = parseDate(todayOverride || todayStr())
  
  if (!start || !end) {
    return {
      daysTotal: 0,
      timePercent: 0,
      notStarted: true,
      isOverdue: false,
      daysRemainingRaw: 0,
      daysRemainingDisplay: 0
    }
  }
  
  const daysTotal = Math.max(1, diffDays(start, end) + 1)
  const daysElapsedRaw = diffDays(start, today) + 1
  const timePercent = clamp((daysElapsedRaw / daysTotal) * 100, 0, 100)
  const notStarted = today < start
  const isOverdue = today > end
  const daysRemainingInclusive = diffDays(today, end) + 1
  
  return {
    daysTotal,
    timePercent,
    notStarted,
    isOverdue,
    daysRemainingRaw: daysRemainingInclusive,
    daysRemainingDisplay: Math.max(0, daysRemainingInclusive)
  }
}

// ============================================================
// STATUS CALCULATION
// ============================================================

/**
 * Determine task status based on remaining daily load.
 * Uses metaHoy exclusively; it does not depend on task start date.
 * Status ranges based on metaHoy:
 * - 0 → "Excelente" (ongreen) - meta completed for today
 * - 1 to 3 → "Excelente" (ongreen)
 * - 4 to 5 → "Bien" (onyellow)
 * - 6 to 7 → "Atención" (onattention)
 * - More than 7 → "Crítico" (critical)
 * @param {Object} stats - Progress statistics from computeCantidadStats or computeChecklistStats
 * @returns {string} Status: 'done', 'notstarted', 'overdue', 'critical', 'ongreen', 'onyellow', 'onattention'
 */
export function statusFromProgress(stats) {
  if (stats.isDone) return 'done'
  if (stats.notStarted) return 'notstarted'
  if (stats.isOverdue) return 'overdue'

  // Use paceReal directly for status calculation (en vivo, sin caché)
  const paceReal = stats.paceReal || 0

  if (paceReal === 0) return 'ongreen'
  if (paceReal >= 1 && paceReal <= 3) return 'ongreen'
  if (paceReal >= 4 && paceReal <= 5) return 'onyellow'
  if (paceReal >= 6 && paceReal <= 7) return 'onattention'
  return 'critical'
}

// ============================================================
// CANTIDAD (QUANTITY) TASK STATISTICS
// ============================================================

/**
 * Calculate statistics for a task of type 'cantidad' (quantity-based).
 * @param {Object} task - Task object with tipo='cantidad', total_units, work_days, log, created_at, due
 * @param {string} [todayOverride] - Optional YYYY-MM-DD to use as "today" (testing)
 * @returns {Object} Comprehensive statistics for cantidad tasks
 */
export function computeCantidadStats(task, todayOverride) {
  // Handle null/undefined values defensively
  const logDates = Object.keys(task.log || {}).filter((date) => parseDate(date))
  const earliestLogDate = logDates.sort()[0]
  // Ajuste 1: Usar start_date o startDate si existe, fallback a created_at
  const startStr = task.start_date || task.startDate
    ? truncateToDate(task.start_date || task.startDate)
    : task.created_at
      ? truncateToDate(task.created_at)
      : earliestLogDate || (todayOverride || todayStr())
  const endStr = task.due ? truncateToDate(task.due) : (todayOverride || todayStr())
  const tKey = todayOverride || todayStr()
  const bt = baseTimeStats(startStr, endStr, tKey)
  
  const log = task.log || {}
  const totalUnits = Number(task.total_units) || 0
  const totalDone = Object.keys(log).reduce((sum, k) => sum + (Number(log[k]) || 0), 0)
  
  // If total_units is null or 0, return safe defaults
  if (totalUnits === 0) {
    return {
      type: 'cantidad',
      status: 'notstarted',
      progressPercent: 0,
      timePercent: bt.timePercent,
      daysTotal: 0,
      daysRemainingDisplay: bt.daysRemainingDisplay,
      notStarted: bt.notStarted,
      isOverdue: bt.isOverdue,
      isDone: false,
      totalUnits: 0,
      totalDone: 0,
      remaining: 0,
      doneToday: 0,
      metaHoy: 0,
      necesitasHoy: 0,
      recomendado: 0,
      recomendadoRestante: 0,
      ritmoActual: 0,
      ritmoNecesario: 0,
      ritmoOriginal: 0,
      diasDeAtraso: 0,
      exigencia: 1,
      isTodayWorkDay: true,
      daysLeftCalendar: diffDays(tKey, endStr),
      unitLabel: 'unidades',
      progressLabel: '0/0 unidades'
    }
  }
  
  const progressPercent = clamp((totalDone / totalUnits) * 100, 0, 100)
  const isDone = totalDone >= totalUnits
  const remaining = Math.max(0, totalUnits - totalDone)
  
  // Ajuste 3: workDaysRemaining cuenta desde HOY inclusive (no desde mañana)
  const doneToday = Number(log[tKey]) || 0
  const doneBeforeToday = totalDone - doneToday
  const remainingBeforeToday = Math.max(0, totalUnits - doneBeforeToday)

  const workDays = task.work_days && task.work_days.length > 0 ? task.work_days : [1, 2, 3, 4, 5]
  const workDaysTotal = countWorkDays(startStr, endStr, workDays)
  // Días hábiles restantes: incluye HOY (si es hábil) y el día de entrega
  // (si es hábil), porque se puede trabajar hasta la fecha límite.
  const workDaysRemaining = countWorkDays(tKey, endStr, workDays)
  const workDaysElapsed = countWorkDays(startStr, tKey, workDays)
  const daysLeftCalendar = diffDays(tKey, endStr)

  // ¿Hoy es un día de trabajo según work_days de la tarea?
  const todayAcademiaDay = jsDayToAcademiaDay(parseDate(tKey).getDay())
  const isTodayWorkDay = workDays.includes(todayAcademiaDay)

  const metaDiariaOriginal = Math.ceil(totalUnits / Math.max(1, workDaysTotal))

  // Base diaria calculada al inicio del día (sin dependencia de doneToday)
  // remainingAlIniciarDia = totalUnits - (totalDone - doneToday)
  // Esto nos da el remaining que había al iniciar el día, independientemente
  // de cuánto progreso se haya hecho hoy, para que metaHoyRestante y
  // recomendadoRestante bajen de 1 en 1.
  const remainingAlIniciarDia = Math.max(0, totalUnits - (totalDone - doneToday))
  const baseDiaria = Math.ceil(remainingAlIniciarDia / Math.max(1, workDaysRemaining))

  // metaHoy para mostrar en UI (valor informativo de "cuánto me falta hoy")
  let metaHoy
  if (isDone) {
    metaHoy = 0
  } else if (bt.isOverdue) {
    metaHoy = remaining // Si está atrasada, la meta es terminarla toda
  } else {
    metaHoy = baseDiaria // metaHoy = baseDiaria actual
  }

  // necesitasHoy dinámico según lo que queda ahora para mostrar en UI
  const necesitasHoy = Math.ceil(remaining / Math.max(1, workDaysRemaining))
  const recomendado = Math.ceil(baseDiaria * 1.15)
  // recomendadoRestante no puede exceder lo que realmente falta (remaining)
  const recomendadoRestante = Math.max(0, Math.min(recomendado - doneToday, remaining))
  const exigencia = metaDiariaOriginal > 0 ? baseDiaria / metaDiariaOriginal : 1

  // metaHoyRestante: cuota del día menos lo ya avanzado hoy.
  // - Normal: baseDiaria - doneToday (también en día NO laborable: la meta
  //   se muestra como "opcional" vía isTodayWorkDay, pero el número es el
  //   mismo que en un día hábil).
  // - Vencida: lo pendiente al inicio del día menos lo de hoy (= remaining).
  // El avance hecho en día de descanso cuenta como adelanto: baja
  // remaining y se refleja en la cuota recalculada del próximo día hábil.
  let metaHoyRestante
  if (isDone) {
    metaHoyRestante = 0
  } else if (bt.isOverdue) {
    metaHoyRestante = Math.min(remaining, Math.max(0, remainingAlIniciarDia - doneToday))
  } else {
    metaHoyRestante = Math.min(remaining, Math.max(0, baseDiaria - doneToday))
  }

  // Cálculo de paceReal para la etiqueta (en vivo, sin caché, pero piecewise)
  // metaHoyOriginal = baseDiaria (ritmo necesario al inicio del día)
  // SI doneToday < metaHoyOriginal: usar metaHoyOriginal para etiqueta (no restar 1)
  // SI doneToday >= metaHoyOriginal: usar paceReal = ceil(remaining / (workDaysRemaining - 1))
  // En día NO laborable no hay cuota que exigir: se evalúa el ritmo hacia
  // adelante (remaining / días hábiles restantes), sin castigar por hoy.
  let paceReal
  if (!isDone && !bt.isOverdue && !isTodayWorkDay) {
    paceReal = Math.ceil(remaining / Math.max(1, workDaysRemaining))
  } else if (doneToday < baseDiaria) {
    // Todavía no completé la cuota de hoy → usar metaHoyOriginal (no restar 1)
    paceReal = baseDiaria
  } else {
    // Ya completé o superé la cuota de hoy → usar fórmula live (restar 1)
    const diasRestantesFuturos = Math.max(0, workDaysRemaining - 1)
    paceReal = diasRestantesFuturos > 0
      ? Math.ceil(remaining / diasRestantesFuturos)
      : (isDone ? 0 : remaining) // Si es el último día, paceReal = remaining (o 0 si está hecho)
  }
  
  const daysElapsedForPace = workDaysElapsed > 0 ? workDaysElapsed : 1
  const ritmoActual = workDaysElapsed > 0 ? totalDone / workDaysElapsed : totalDone
  
  let ritmoNecesario
  if (isDone) {
    ritmoNecesario = 0
  } else if (bt.isOverdue) {
    ritmoNecesario = remaining
  } else {
    ritmoNecesario = remaining / Math.max(1, workDaysRemaining)
  }
  
  const ritmoOriginal = totalUnits / Math.max(1, workDaysTotal)
  const esperadoHoy = ritmoOriginal * workDaysElapsed
  const diferencia = totalDone - esperadoHoy
  const diasDeAtraso = ritmoOriginal > 0 ? diferencia / ritmoOriginal : 0
  
  const statsForStatus = {
    isDone,
    progressPercent,
    urgencyRatio: exigencia,
    notStarted: bt.notStarted,
    isOverdue: bt.isOverdue,
    daysRemainingDisplay: Math.max(0, workDaysRemaining),
    workDaysRemaining: Math.max(0, workDaysRemaining),
    remaining,
    ritmoActual,
    ritmoNecesario,
    ritmoOriginal,
    diasDeAtraso,
    exigencia,
    necesitasHoy,
    doneToday,
    baseDiaria,
    metaHoy,
    paceReal // Nuevo: ritmo real para etiqueta (en vivo)
  }

  let status = statusFromProgress(statsForStatus)
  // En día de descanso el badge no puede ser "Crítico": se limita a "Atención".
  // paceReal sigue reportando el ritmo real hacia el vencimiento.
  if (!isDone && !bt.isOverdue && !bt.notStarted && !isTodayWorkDay && status === 'critical') {
    status = 'onattention'
  }

  return {
    type: 'cantidad',
    status,
    progressPercent,
    timePercent: bt.timePercent,
    daysTotal: workDaysTotal,
    daysRemainingDisplay: Math.max(0, workDaysRemaining),
    notStarted: bt.notStarted,
    isOverdue: bt.isOverdue,
    isDone,
    totalUnits,
    totalDone,
    remaining,
    doneToday,
    metaHoy,
    necesitasHoy,
    metaHoyRestante,
    baseDiaria,
    recomendado,
    recomendadoRestante,
    ritmoActual,
    ritmoNecesario,
    ritmoOriginal,
    diasDeAtraso,
    exigencia,
    isTodayWorkDay,
    daysLeftCalendar,
    paceReal, // Nuevo: ritmo real para etiqueta (en vivo)
    unitLabel: 'unidades',
    progressLabel: `${totalDone}/${totalUnits} unidades`
  }
}

// ============================================================
// CHECKLIST TASK STATISTICS
// ============================================================

/**
 * Calculate statistics for a task of type 'checklist' (subtask-based).
 * @param {Object} task - Task object with tipo='checklist', subtasks, work_days, created_at, due
 * @returns {Object} Comprehensive statistics for checklist tasks
 */
export function computeChecklistStats(task, todayOverride) {
  const tKey = todayOverride || todayStr()
  // Ajuste 1: Usar start_date o startDate si existe, fallback a created_at
  const startStr = task.start_date || task.startDate
    ? truncateToDate(task.start_date || task.startDate)
    : task.created_at
      ? truncateToDate(task.created_at)
      : tKey
  const endStr = task.due ? truncateToDate(task.due) : tKey
  const bt = baseTimeStats(startStr, endStr, tKey)
  
  const subtasks = task.subtasks || []
  const totalSub = subtasks.length
  const doneSub = subtasks.filter(s => s.done).length
  const progressPercent = totalSub > 0 ? (doneSub / totalSub) * 100 : 0
  const isDone = totalSub > 0 && doneSub === totalSub
  const remaining = Math.max(0, totalSub - doneSub)
  
  const workDays = task.work_days && task.work_days.length > 0 ? task.work_days : [1, 2, 3, 4, 5]
  const workDaysTotal = countWorkDays(startStr, endStr, workDays)
  // Días hábiles restantes: incluye HOY (si es hábil) y el día de entrega
  // (si es hábil), porque se puede trabajar hasta la fecha límite.
  const workDaysRemaining = countWorkDays(tKey, endStr, workDays)
  const workDaysElapsed = countWorkDays(startStr, tKey, workDays)
  const daysLeftCalendar = diffDays(tKey, endStr)

  const todayAcademiaDay = jsDayToAcademiaDay(parseDate(tKey).getDay())
  const isTodayWorkDay = workDays.includes(todayAcademiaDay)

  const necesitasHoy = isDone ? 0 : Math.ceil(remaining / Math.max(1, workDaysRemaining))
  const metaHoy = necesitasHoy // For checklist, metaHoy = necesitasHoy

  const ritmoActual = workDaysElapsed > 0 ? doneSub / Math.max(1, workDaysElapsed) : 0

  let ritmoNecesario
  if (isDone) {
    ritmoNecesario = 0
  } else if (bt.isOverdue) {
    ritmoNecesario = remaining
  } else {
    ritmoNecesario = remaining / Math.max(1, workDaysRemaining)
  }

  const ritmoOriginal = totalSub / Math.max(1, workDaysTotal)
  const esperadoHoy = ritmoOriginal * workDaysElapsed
  const diferencia = doneSub - esperadoHoy
  const diasDeAtraso = ritmoOriginal > 0 ? diferencia / ritmoOriginal : 0

  // Cálculo de paceReal para la etiqueta (en vivo, sin caché)
  // En día NO laborable no hay cuota que exigir: se evalúa el ritmo hacia
  // adelante (remaining / días hábiles restantes), sin castigar por hoy.
  const paceReal = (!isDone && !bt.isOverdue && !isTodayWorkDay)
    ? Math.ceil(remaining / Math.max(1, workDaysRemaining))
    : (() => {
        const diasRestantesFuturos = Math.max(0, workDaysRemaining - 1)
        return diasRestantesFuturos > 0
          ? Math.ceil(remaining / diasRestantesFuturos)
          : (isDone ? 0 : remaining)
      })()

  const statsForStatus = {
    isDone,
    notStarted: bt.notStarted,
    isOverdue: bt.isOverdue,
    daysRemainingDisplay: Math.max(0, workDaysRemaining),
    workDaysRemaining: Math.max(0, workDaysRemaining),
    remaining,
    ritmoActual,
    ritmoNecesario,
    ritmoOriginal,
    diasDeAtraso,
    necesitasHoy,
    doneToday: 0,
    baseDiaria: 0,
    metaHoy,
    paceReal // Nuevo: ritmo real para etiqueta (en vivo)
  }
  let status = statusFromProgress(statsForStatus)
  // En día de descanso el badge no puede ser "Crítico": se limita a "Atención".
  if (!isDone && !bt.isOverdue && !bt.notStarted && !isTodayWorkDay && status === 'critical') {
    status = 'onattention'
  }

  return {
    type: 'checklist',
    status,
    progressPercent,
    timePercent: bt.timePercent,
    daysTotal: workDaysTotal,
    daysRemainingDisplay: Math.max(0, workDaysRemaining),
    notStarted: bt.notStarted,
    isOverdue: bt.isOverdue,
    isDone,
    totalSub,
    doneSub,
    remaining,
    necesitasHoy,
    metaHoy,
    baseDiaria: 0,
    ritmoActual,
    ritmoNecesario,
    ritmoOriginal,
    diasDeAtraso,
    isTodayWorkDay,
    daysLeftCalendar,
    progressLabel: `${doneSub}/${totalSub} subtareas`
  }
}

// ============================================================
// DISPATCHER
// ============================================================

/**
 * Get task statistics based on task type.
 * @param {Object} task - Task object with tipo field ('cantidad' or 'checklist')
 * @param {string} [todayOverride] - Optional YYYY-MM-DD to use as "today" (testing)
 * @returns {Object} Task statistics
 */
export function getTaskStats(task, todayOverride) {
  if (task.tipo === 'cantidad') {
    return computeCantidadStats(task, todayOverride)
  }
  return computeChecklistStats(task, todayOverride)
}

// ============================================================
// LABEL UTILITIES
// ============================================================

/**
 * Generate a human-readable label for days remaining.
 * @param {Object} stats - Task statistics
 * @returns {string} Human-readable days remaining label
 */
export function daysRemainingLabel(stats) {
  if (stats.isDone) return 'Completada'
  if (stats.notStarted) return 'Aún no inicia'
  if (stats.isOverdue) return 'Venció'
  if (stats.daysRemainingDisplay === 0) return 'Vence hoy'
  return `${stats.daysRemainingDisplay} ${pluralDias(stats.daysRemainingDisplay)} restantes`
}

export function getDueRemainingLabel(task, stats = {}) {
  if (!task) return daysRemainingLabel(stats)

  if (stats.isDone) return 'Completada'
  if (stats.notStarted) return 'Aún no inicia'
  if (stats.isOverdue) return 'Venció'

  const dueValue = task.due || null
  if (!dueValue) return daysRemainingLabel(stats)

  const now = new Date()
  const dueDate = parseLocalDate(dueValue)
  if (Number.isNaN(dueDate.getTime())) return daysRemainingLabel(stats)

  const currentTime = new Date(now)
  const todayStart = new Date(currentTime)
  todayStart.setHours(0, 0, 0, 0)

  const dueStart = new Date(dueDate)
  dueStart.setHours(0, 0, 0, 0)

  const dayDiff = Math.round((dueStart - todayStart) / 86400000)

  if (dayDiff === 0) {
    const diffHours = Math.max(0, (dueDate.getTime() - now.getTime()) / 3600000)
    if (diffHours > 0 && diffHours <= 12) {
      const hoursLeft = Math.max(1, Math.ceil(diffHours))
      return `Vence en ${hoursLeft} ${hoursLeft === 1 ? 'hora' : 'horas'}`
    }

    const timePart = task.due_time
      ? task.due_time.slice(0, 5)
      : (String(task.due).includes('T') ? dueDate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }) : '')
    return timePart ? `Vence hoy, ${timePart}` : 'Vence hoy'
  }

  if (dayDiff === 1) return 'Vence mañana'

  const daysRemaining = Math.max(0, dayDiff)
  return `Faltan ${daysRemaining} ${pluralDias(daysRemaining)}`
}

/**
 * Unified due-date summary used by BOTH the task card and the detail modal,
 * so both surfaces always show the same numbers. Combines calendar days
 * (stats.daysLeftCalendar) and remaining work days (stats.daysRemainingDisplay,
 * which counts work days from today through the due date, inclusive).
 * @param {Object} task - Task object
 * @param {Object} stats - Task statistics from getTaskStats
 * @returns {string} Human-readable summary, e.g. "Faltan 7 días · 5 días hábiles"
 */
export function dueRemainingSummary(task, stats = {}) {
  if (!task) return daysRemainingLabel(stats)

  if (stats.isDone) return 'Completada'
  if (stats.notStarted) return 'Aún no inicia'
  if (stats.isOverdue) return 'Venció'

  const dueValue = task.due || null
  if (!dueValue) return daysRemainingLabel(stats)

  const cal = typeof stats.daysLeftCalendar === 'number' ? stats.daysLeftCalendar : null
  if (cal === null) return daysRemainingLabel(stats)

  if (cal === 0) return 'Vence hoy'
  if (cal === 1) return 'Vence mañana'

  const calLabel = `Faltan ${cal} ${pluralDias(cal)}`
  const hab = Math.max(0, stats.daysRemainingDisplay ?? 0)
  if (hab <= 0) return calLabel
  return `${calLabel} · ${hab} ${hab === 1 ? 'día hábil' : 'días hábiles'}`
}

/**
 * Get plural form of "día".
 * @param {number} n - Number
 * @returns {string} "día" or "días"
 */
function pluralDias(n) {
  return Math.abs(n) === 1 ? 'día' : 'días'
}
