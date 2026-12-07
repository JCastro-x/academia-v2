import { useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useParams, Link, useLocation, useNavigate } from 'react-router-dom'
import { useUIStore } from '../stores/ui.store.js'
import { useProfile, useProfileRealtimeSync } from '../features/profile/hooks.js'
import { useSemesters } from '../features/semesters/hooks.js'
import { pickPreferredSemester } from '../lib/preferred-semester.js'
import { playSound, unlockAudio } from '../lib/sound.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ImportModal from '../components/ImportModal.jsx'
import UndoToast from '../components/UndoToast.jsx'
import Lightbox from '../components/Lightbox.jsx'
import TopBar from '../components/TopBar.jsx'
import GlobalModalHost from '../components/GlobalModalHost.jsx'
import PwaSuggestBanners from '../components/PwaSuggestBanners.jsx'
import ServiceWorkerUpdateBanner from '../components/ServiceWorkerUpdateBanner.jsx'
import OfflineIndicator from '../components/OfflineIndicator.jsx'
import ToastContainer from '../components/ToastContainer.jsx'
import { getContrastTextColor } from '../lib/contrast.js'
import PomodoroRuntime from '../features/pomodoro/PomodoroRuntime.jsx'
import PomodoroPictureInPicture from '../features/pomodoro/PomodoroPictureInPicture.jsx'

export default function AppLayout() {
  const { semesterId } = useParams()
  const effectiveSemesterId = semesterId
  const navigate = useNavigate()
  const location = useLocation()
  const prevPathRef = useRef(location.pathname)
  const {
    isSidebarCollapsed, toggleSidebar,
    isMuted, toggleMute,
    modoOscuro, tipografia, temaColor, sonidosInteraccion, horaFormato,
    setModoOscuro, setTipografia, setTemaColor, setSonidosInteraccion, setHoraFormato, setMuted,
    setOnline, setOffline,
    addToast,
  } = useUIStore()

  useEffect(() => {
    const handleGlobalToast = (event) => {
      const { type = 'error', message } = event.detail || {}
      if (!message) return
      addToast({ type, message })
    }

    window.addEventListener('academia:toast', handleGlobalToast)
    return () => window.removeEventListener('academia:toast', handleGlobalToast)
  }, [addToast])

  useEffect(() => {
    const unlockFromGesture = () => {
      void unlockAudio().then((context) => {
        if (!context || context.state === 'running') {
          window.removeEventListener('pointerdown', unlockFromGesture, true)
          window.removeEventListener('keydown', unlockFromGesture, true)
        }
      })
    }

    window.addEventListener('pointerdown', unlockFromGesture, true)
    window.addEventListener('keydown', unlockFromGesture, true)
    return () => {
      window.removeEventListener('pointerdown', unlockFromGesture, true)
      window.removeEventListener('keydown', unlockFromGesture, true)
    }
  }, [])

  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      playSound('nav')
    }
    prevPathRef.current = location.pathname
  }, [location.pathname])

  // Inicializar estado online y listeners
  useEffect(() => {
    const handleOnline = () => setOnline()
    const handleOffline = () => setOffline()
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    if (!navigator.onLine) setOffline()
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [setOnline, setOffline])

  // Hidratación: perfil guardado → ui.store (al montar AppLayout)
  const { data: profile } = useProfile()
  useProfileRealtimeSync()
  const { data: semesters, isLoading: semestersLoading, error: semestersError } = useSemesters()

  useEffect(() => {
    if (!effectiveSemesterId) return
    if (semestersLoading || semestersError || !semesters) return

    const currentSemester = semesters.find((semester) => semester.id === effectiveSemesterId)
    if (currentSemester) return

    if (semesters.length > 0) {
      const nextSemester = pickPreferredSemester(semesters)
      navigate(`/s/${nextSemester.id}`, { replace: true })
      return
    }

    navigate('/create-first-semester', { replace: true })
  }, [effectiveSemesterId, semesters, semestersLoading, semestersError, navigate])

  useEffect(() => {
    if (!profile) return

    const storedHoraFormato = typeof window !== 'undefined' ? localStorage.getItem('academia-hora-formato') : null
    const nextModoOscuro = profile.modo_oscuro ?? modoOscuro
    const nextTipografia = profile.tipografia ?? tipografia
    const nextTemaColor = profile.tema_color ?? temaColor
    const nextSonidosInteraccion = profile.sonidos_interaccion ?? sonidosInteraccion
    const nextHoraFormato = storedHoraFormato === '12h' || storedHoraFormato === '24h'
      ? storedHoraFormato
      : (profile.hora_formato === '12h' || profile.hora_formato === '24h' ? profile.hora_formato : '12h')

    setModoOscuro(nextModoOscuro)
    setTipografia(nextTipografia)
    setTemaColor(nextTemaColor)
    setSonidosInteraccion(nextSonidosInteraccion)
    setHoraFormato(nextHoraFormato)

    if (typeof window !== 'undefined') {
      localStorage.setItem('academia-theme-dark', String(nextModoOscuro))
      localStorage.setItem('academia-theme-font', nextTipografia)
      localStorage.setItem('academia-theme-color', nextTemaColor)
      localStorage.setItem('academia-hora-formato', nextHoraFormato)
    }
  }, [profile, setModoOscuro, setTipografia, setTemaColor, setSonidosInteraccion, setHoraFormato])

  // Mapeo de nombre corto de tipografía a CSS font-family
  const FONT_MAP = {
    'Inter': 'Inter, system-ui, sans-serif',
    'Roboto': 'Roboto, system-ui, sans-serif',
    'Open Sans': '"Open Sans", system-ui, sans-serif',
    'System UI': 'system-ui, -apple-system, sans-serif',
  }

  // Aplicación de tema desde ui.store (preview en vivo)
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', modoOscuro)
    document.documentElement.style.setProperty('--color-primary', temaColor)
    document.documentElement.style.setProperty('--color-primary-fg', getContrastTextColor(temaColor))
    document.documentElement.style.setProperty('--font-family', FONT_MAP[tipografia] || 'Inter, system-ui, sans-serif')
    setMuted(sonidosInteraccion === 'off')
  }, [modoOscuro, tipografia, temaColor, sonidosInteraccion, setMuted])

  const navItems = [
    { path: '', label: 'Inicio', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { type: 'divider' },
    { path: 'calendar', label: 'Calendario', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { path: 'schedule', label: 'Plan Semestral', icon: 'M9 5H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
    { type: 'divider' },
    { path: 'subjects', label: 'Materias', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' },
    { path: 'tasks', label: 'Tareas', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
    { path: 'grades', label: 'Calificaciones', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { path: 'notes', label: 'Notas', icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
    { path: 'topics', label: 'Temas', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { type: 'divider' },
    { path: 'habits', label: 'Hábitos', icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15' },
    { path: 'clock', label: 'Reloj', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
    { type: 'divider' },
    { path: 'semesters', label: 'Semestres', icon: 'M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7zm3 4h10M7 15h6' },
    { path: 'profile', label: 'Perfil', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  ]

  const mobileNavItems = [
    navItems[0], // Inicio
    navItems[5], // Tareas
    navItems[13], // Perfil
  ]

  const mobileNavItemsLeft = [
    navItems[0], // Inicio
    navItems[6], // Tareas
  ]

  const mobileNavItemsRight = [
    navItems[5], // Materias
    { path: 'menu', label: 'Menú', icon: 'M4 6h16M4 12h16M4 18h16' }, // Menú hamburguesa
  ]

  const isActive = (path) => {
    if (path === '') return location.pathname === `/s/${effectiveSemesterId}`
    return location.pathname === `/s/${effectiveSemesterId}/${path}`
  }

  // Handlers para los botones del TopBar
  const { openModal } = useUIStore()
  const handleOpenClassModal = () => openModal('subject')
  const handleOpenQuickAdd = () => openModal('quickadd')

  return (
    <div className="h-screen flex flex-col bg-gray-50 dark:bg-[var(--dm-bg)] overflow-hidden">
      <TopBar onOpenClassModal={handleOpenClassModal} onOpenQuickAdd={handleOpenQuickAdd} />

      <div className="flex relative flex-1 min-h-0 overflow-visible">
        {/* Mobile Overlay */}
        {!isSidebarCollapsed && (
          <div 
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
            onClick={toggleSidebar}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`bg-white dark:bg-[var(--dm-surface)] border-r border-gray-200 dark:border-[var(--dm-border)] transition-all duration-300 fixed top-0 md:sticky md:top-0 z-50 h-full overflow-y-auto ${
            isSidebarCollapsed ? '-translate-x-full md:w-16 md:translate-x-0' : 'w-80 translate-x-0 md:w-64'
          }`}
        >
          <nav className="px-4 pb-4 pt-2 md:p-4">
            <ul className="space-y-0.5">
              {navItems.map((item, index) => {
                if (item.type === 'divider') {
                  return (
                    <li key={`divider-${index}`} className="py-2">
                      <div className={`border-t border-gray-200 dark:border-[var(--dm-border)] ${isSidebarCollapsed ? 'mx-2' : ''}`} />
                    </li>
                  )
                }

                return (
                  <li key={item.path}>
                    <Link
                      to={`/s/${effectiveSemesterId}/${item.path}`}
                      onClick={() => {
                        if (window.innerWidth < 768) toggleSidebar()
                      }}
                      className={`flex items-center gap-3 p-1.5 rounded-lg transition-colors ${
                        isActive(item.path)
                          ? 'text-[var(--color-primary)]'
                          : 'text-gray-700 dark:text-[var(--dm-text)] hover:bg-gray-100 dark:hover:bg-[var(--dm-border)]'
                      }`}
                      style={isActive(item.path) ? { backgroundColor: 'color-mix(in srgb, var(--color-primary) 15%, transparent)' } : undefined}
                    >
                      <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={isActive(item.path) ? { color: 'var(--color-primary)' } : undefined}>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                      </svg>
                      {!isSidebarCollapsed && <span>{item.label}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 basis-0 min-w-0 max-w-full h-full overflow-x-hidden overflow-y-auto overscroll-contain p-4 pb-[calc(var(--mobile-bottom-bar-height)+env(safe-area-inset-bottom)+1.5rem)] min-[640px]:pb-0 md:p-6 md:pb-0">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-[60] border-t border-[var(--dm-border)] bg-[var(--dm-surface)]/95 px-2 py-2 shadow-[0_-10px_30px_rgba(15,23,42,0.08)] backdrop-blur-md max-[639px]:h-[calc(var(--mobile-bottom-bar-height)+env(safe-area-inset-bottom))] max-[639px]:pb-[calc(0.5rem+env(safe-area-inset-bottom))] max-[639px]:pt-2 md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-between gap-1">
          {/* Left side: Inicio, Tareas */}
          <div className="flex-1 grid grid-cols-2 gap-1">
            {mobileNavItemsLeft.map((item) => {
              const active = isActive(item.path)
              const to = item.path ? `/s/${effectiveSemesterId}/${item.path}` : `/s/${effectiveSemesterId}`

              return (
                <Link
                  key={item.path || 'home'}
                  to={to}
                  className={`flex flex-col items-center justify-center rounded-xl px-2 py-2 text-[10px] font-medium transition-colors ${
                    active ? 'text-[var(--color-primary)]' : 'text-[var(--dm-text-muted)] opacity-80'
                  }`}
                  style={active ? { backgroundColor: 'color-mix(in srgb, var(--color-primary) 14%, transparent)' } : undefined}
                >
                  <svg className="mb-1 h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                  </svg>
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>
          
          {/* Center: + button */}
          <button
            onClick={handleOpenQuickAdd}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
            style={{ color: '#000000' }}
          >
            <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          </button>
          
          {/* Right side: Perfil, Menú */}
          <div className="flex-1 grid grid-cols-2 gap-1">
            {mobileNavItemsRight.map((item) => {
              if (item.path === 'menu') {
                return (
                  <button
                    key="menu"
                    onClick={toggleSidebar}
                    className="flex flex-col items-center justify-center rounded-xl px-2 py-2 text-[10px] font-medium transition-colors text-[var(--dm-text-muted)] opacity-80 hover:bg-[color-mix(in_srgb,var(--color-primary)_14%,transparent)] hover:text-[var(--color-primary)]"
                  >
                    <svg className="mb-1 h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                    </svg>
                    <span>{item.label}</span>
                  </button>
                )
              }
              
              const active = isActive(item.path)
              const to = item.path ? `/s/${effectiveSemesterId}/${item.path}` : `/s/${effectiveSemesterId}`

              return (
                <Link
                  key={item.path || 'home'}
                  to={to}
                  className={`flex flex-col items-center justify-center rounded-xl px-2 py-2 text-[10px] font-medium transition-colors ${
                    active ? 'text-[var(--color-primary)]' : 'text-[var(--dm-text-muted)] opacity-80'
                  }`}
                  style={active ? { backgroundColor: 'color-mix(in srgb, var(--color-primary) 14%, transparent)' } : undefined}
                >
                  <svg className="mb-1 h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                  </svg>
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </nav>

      <ConfirmDialog />
      <ImportModal />
      <UndoToast />
      <Lightbox />
      <GlobalModalHost />
      <PwaSuggestBanners />
      <ServiceWorkerUpdateBanner />
      <OfflineIndicator />
      <ToastContainer />
      <PomodoroRuntime />
      <PomodoroPictureInPicture />
    </div>
  )
}