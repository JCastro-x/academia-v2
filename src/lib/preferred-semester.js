// Selección de semestre preferido: último usado → activo → primero de la lista.
// Lo usa SessionRedirect, Auth, AuthCallback, AppLayout y CreateFirstSemester.

export const LAST_SEMESTER_STORAGE_KEY = 'academia:lastSemesterId'

export function getLastSemesterId() {
  try {
    return localStorage.getItem(LAST_SEMESTER_STORAGE_KEY)
  } catch {
    return null
  }
}

export function pickPreferredSemester(semesters) {
  if (!semesters?.length) return null
  const lastId = getLastSemesterId()
  return (
    semesters.find((s) => s.id === lastId) ||
    semesters.find((s) => s.activo) ||
    semesters[0]
  )
}
