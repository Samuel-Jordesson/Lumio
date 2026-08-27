import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { api } from '../services/api'
import { useAuth } from './AuthContext'

export type Theme = 'light' | 'dark' | 'mono'

interface ThemeContextType {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

const STORAGE_KEY = 'lumio-theme'

// O tema vive no perfil (acompanha o usuário em qualquer dispositivo), mas
// também fica no localStorage para ser aplicado antes de a sessão carregar —
// sem isso a tela piscaria em branco a cada abertura para quem usa o escuro.
const THEMES: Theme[] = ['light', 'dark', 'mono']

const readStored = (): Theme => {
  try {
    const value = localStorage.getItem(STORAGE_KEY) as Theme
    return THEMES.includes(value) ? value : 'light'
  } catch {
    return 'light'
  }
}

const apply = (theme: Theme) => {
  // O preto e branco parte do tema escuro — fundo preto, texto e ícones
  // brancos — com a cor drenada por um filtro. O filtro é o único jeito de
  // alcançar também as cores que vêm em estilo inline (avatares, distintivos
  // de nível), que uma folha de estilo com classes não sobrescreveria.
  document.documentElement.classList.toggle('dark', theme === 'dark' || theme === 'mono')
  document.documentElement.classList.toggle('mono', theme === 'mono')
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Modo anônimo ou storage bloqueado: o tema ainda funciona nesta sessão.
  }
}

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setThemeState] = useState<Theme>(readStored)
  const { user } = useAuth()

  useEffect(() => {
    apply(theme)
  }, [theme])

  // Ao carregar a sessão, o perfil é a fonte da verdade — é ele que traz a
  // escolha feita em outro dispositivo.
  useEffect(() => {
    if (user?.theme && user.theme !== theme) {
      setThemeState(user.theme)
    }
    // Só reage ao tema vindo do servidor; mudanças locais são tratadas em setTheme.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.theme])

  const setTheme = (next: Theme) => {
    setThemeState(next)

    // Aplica na hora e salva em segundo plano: a troca não deve esperar a rede.
    if (user) {
      api.put('/users/theme', { theme: next }).catch(() => {
        // Falha ao salvar não desfaz a escolha local — ela vale nesta sessão e
        // será reenviada na próxima troca.
      })
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme precisa estar dentro de ThemeProvider')
  return context
}
