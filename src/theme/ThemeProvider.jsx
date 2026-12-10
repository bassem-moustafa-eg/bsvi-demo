import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'

/**
 * Theme layer.
 *
 * Two brand palettes (Nile = teal/navy, Sand = clay/espresso), each in a light
 * and a dark mode, so four themes. A theme is presentation only: it changes
 * tokens in index.css and never touches data, scope or copy. Direction (RTL /
 * LTR) is owned by the locale provider and works with every theme because the
 * layout uses logical properties.
 *
 * The choice is stored per signed-in account on this device, so two people
 * sharing a machine keep their own theme, and a signed-out visitor still gets
 * a stable default.
 */
export const THEMES = [
  {
    id: 'nile-light',
    palette: 'nile',
    mode: 'light',
    nameEn: 'Nile light',
    nameAr: 'نايل — فاتح',
    hintEn: 'Navy and teal on white',
    hintAr: 'كحلي وفيروزي على أبيض',
    swatch: ['#10243a', '#14b8a6', '#f5f7fa'],
  },
  {
    id: 'nile-dark',
    palette: 'nile',
    mode: 'dark',
    nameEn: 'Nile dark',
    nameAr: 'نايل — غامق',
    hintEn: 'Navy surfaces, teal accents',
    hintAr: 'أسطح كحلية ولمسات فيروزية',
    swatch: ['#0b1220', '#2dd4bf', '#111a27'],
  },
  {
    id: 'sand-light',
    palette: 'sand',
    mode: 'light',
    nameEn: 'Sand light',
    nameAr: 'رملي — فاتح',
    hintEn: 'Espresso and clay on warm paper',
    hintAr: 'بني داكن وطيني على ورق دافئ',
    swatch: ['#2b1d14', '#b26b2e', '#faf7f2'],
  },
  {
    id: 'sand-dark',
    palette: 'sand',
    mode: 'dark',
    nameEn: 'Sand dark',
    nameAr: 'رملي — غامق',
    hintEn: 'Warm charcoal, amber accents',
    hintAr: 'فحمي دافئ ولمسات كهرمانية',
    swatch: ['#16100c', '#e0a06a', '#1c1511'],
  },
]

export const DEFAULT_THEME = 'nile-light'

const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0]
const keyFor = (scope) => `pvm.theme.${scope || 'guest'}`

function readStored(scope) {
  try {
    const own = window.localStorage.getItem(keyFor(scope))
    if (own && THEMES.some((t) => t.id === own)) return own
    const shared = window.localStorage.getItem('pvm.theme')
    if (shared && THEMES.some((t) => t.id === shared)) return shared
  } catch (err) {
    // Private browsing with storage disabled: fall through to the default.
  }
  return DEFAULT_THEME
}

function apply(theme) {
  const root = document.documentElement
  root.dataset.palette = theme.palette
  root.dataset.mode = theme.mode
  root.dataset.theme = theme.id
  root.style.colorScheme = theme.mode === 'dark' ? 'dark' : 'light'
}

const ThemeContext = createContext(null)

export function ThemeProvider({ children }) {
  const { user } = useAuth()
  const scope = user?.email || user?.id || 'guest'
  const [themeId, setThemeId] = useState(() => readStored(scope))

  // A different person on the same device gets their own theme, not the last
  // person's.
  useEffect(() => {
    setThemeId(readStored(scope))
  }, [scope])

  useEffect(() => {
    const theme = themeById(themeId)
    apply(theme)
    try {
      window.localStorage.setItem(keyFor(scope), theme.id)
      window.localStorage.setItem('pvm.theme', theme.id)
    } catch (err) {
      // Storage may be unavailable; the theme still applies for this session.
    }
  }, [themeId, scope])

  const setTheme = useCallback((id) => {
    if (THEMES.some((t) => t.id === id)) setThemeId(id)
  }, [])

  const toggleMode = useCallback(() => {
    setThemeId((current) => {
      const theme = themeById(current)
      return `${theme.palette}-${theme.mode === 'dark' ? 'light' : 'dark'}`
    })
  }, [])

  const value = useMemo(() => {
    const theme = themeById(themeId)
    return { theme, themeId, setTheme, toggleMode, mode: theme.mode, palette: theme.palette, themes: THEMES }
  }, [themeId, setTheme, toggleMode])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}

export default ThemeProvider
