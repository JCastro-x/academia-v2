import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getEvents,
  getEventsByMonth,
  getEventsBySubject,
  getEventById,
  getFutureEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  eventsQueryKeys,
} from './api.js'
import {
  ensureEvaluationPeriodForEvent,
  evaluationPeriodsQueryKeys,
} from '../evaluation-periods/api.js'
import { toLocalDateString } from '../../lib/date-utils.js'

export function useEvents(semesterId) {
  return useQuery({
    queryKey: eventsQueryKeys.bySemester(semesterId),
    queryFn: () => getEvents(semesterId),
    enabled: !!semesterId,
  })
}

export function useFutureEvents(semesterId) {
  return useQuery({
    queryKey: eventsQueryKeys.future(semesterId),
    queryFn: () => getFutureEvents(semesterId),
    enabled: !!semesterId,
  })
}

export function useEventsByMonth(semesterId, year, month) {
  return useQuery({
    queryKey: eventsQueryKeys.byMonth(semesterId, year, month),
    queryFn: () => getEventsByMonth(semesterId, year, month),
    enabled: !!semesterId && !!year && !!month,
  })
}

export function useEventsBySubject(subjectId) {
  return useQuery({
    queryKey: eventsQueryKeys.bySubject(subjectId),
    queryFn: () => getEventsBySubject(subjectId),
    enabled: !!subjectId,
  })
}

export function useEvent(id) {
  return useQuery({
    queryKey: eventsQueryKeys.byId(id),
    queryFn: () => getEventById(id),
    enabled: !!id,
  })
}

// Si el evento es un parcial con materia, crea o vincula el periodo de
// evaluación correspondiente y refresca las queries del desplegable.
async function syncEvaluationPeriodForEvent(queryClient, data) {
  if (data.tipo !== 'parcial' || !data.subject_id) return
  try {
    const fecha = data.start_at ? toLocalDateString(new Date(data.start_at)) : null
    const period = await ensureEvaluationPeriodForEvent({
      subject_id: data.subject_id,
      nombre: data.nombre,
      fecha,
    })
    if (period) {
      queryClient.invalidateQueries({
        queryKey: evaluationPeriodsQueryKeys.bySubject(data.subject_id),
      })
    }
  } catch (error) {
    console.warn('No se pudo sincronizar el periodo de evaluación', error)
  }
}

export function useCreateEvent() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createEvent,
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: eventsQueryKeys.bySemester(data.semester_id) })
      queryClient.invalidateQueries({ queryKey: eventsQueryKeys.all })
      await syncEvaluationPeriodForEvent(queryClient, data)
    },
  })
}

export function useUpdateEvent() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, updates }) => updateEvent(id, updates),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: eventsQueryKeys.byId(data.id) })
      queryClient.invalidateQueries({ queryKey: eventsQueryKeys.bySemester(data.semester_id) })
      queryClient.invalidateQueries({ queryKey: eventsQueryKeys.all })
      await syncEvaluationPeriodForEvent(queryClient, data)
    },
  })
}

export function useDeleteEvent() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteEvent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: eventsQueryKeys.all })
    },
  })
}
