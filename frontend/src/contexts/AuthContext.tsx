import React, { createContext, useContext, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../services/api'
import toast from 'react-hot-toast'

interface User {
  id: string
  username: string
  email: string
  name: string
  avatar?: string
  bio?: string
  theme?: 'light' | 'dark'
  role?: 'user' | 'admin'
  xp?: number
  followersCount: number
  followingCount: number
  postsCount: number
}

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  isAdmin: boolean
  register: (userData: RegisterData) => Promise<void>
  logout: () => void
  updateProfile: (data: any) => Promise<void>
  /** Atualiza só o XP, quando o servidor avisa que a pessoa ganhou pontos. */
  applyXp: (xp: number) => void
}

interface RegisterData {
  username: string
  email: string
  password: string
  name: string
  inviteCode: string
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`
      checkAuth()
    } else {
      setIsLoading(false)
    }
  }, [])

  const checkAuth = async () => {
    try {
      console.log('🔍 Verificando autenticação...')
      const response = await api.get('/auth/me')
      console.log('✅ Usuário autenticado:', response.data)
      setUser(response.data)
      setIsAuthenticated(true)
    } catch (error) {
      console.log('❌ Erro na verificação de auth:', error)
      localStorage.removeItem('token')
      delete api.defaults.headers.common['Authorization']
      setUser(null)
      setIsAuthenticated(false)
    } finally {
      setIsLoading(false)
    }
  }

  const login = async (email: string, password: string) => {
    try {
      const response = await api.post('/auth/login', { email, password })
      const { token, user } = response.data

      localStorage.setItem('token', token)
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`

      setUser(user)
      setIsAuthenticated(true)
      toast.success('Login realizado com sucesso!')
      navigate('/')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao fazer login')
      throw error
    }
  }

  const register = async (userData: RegisterData) => {
    try {
      const response = await api.post('/auth/register', userData)
      const { token, user } = response.data
      
      localStorage.setItem('token', token)
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`
      
      setUser(user)
      setIsAuthenticated(true)
      toast.success('Conta criada com sucesso!')
      navigate('/')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao criar conta')
      throw error
    }
  }

  const applyXp = (xp: number) => {
    setUser((current) => (current ? { ...current, xp } : current))
  }

  const logout = () => {
    localStorage.removeItem('token')
    delete api.defaults.headers.common['Authorization']
    setUser(null)
    setIsAuthenticated(false)
    navigate('/login')
    toast.success('Logout realizado com sucesso!')
  }

  const updateProfile = async (data: any) => {
    try {
      const isFormData = typeof FormData !== 'undefined' && data instanceof FormData
      const response = await api.put('/users/profile', data, isFormData ? {
        headers: { 'Content-Type': 'multipart/form-data' }
      } : undefined)
      
      // Atualiza o estado global do usuário
      setUser(response.data)
      
      return response.data // Retorna os dados atualizados
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao atualizar perfil')
      throw error
    }
  }

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isAdmin: user?.role === 'admin',
      isLoading,
      login,
      register,
      logout,
      updateProfile,
      applyXp
    }}>
      {children}
    </AuthContext.Provider>
  )
}
