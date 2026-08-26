import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, Mail, Lock, User, AtSign, Ticket, Check } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import Logo from '../components/Logo'
import useIsMobile from '../hooks/useIsMobile'

interface RegisterForm {
  name: string
  username: string
  email: string
  password: string
  confirmPassword: string
}

const Register = () => {
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const { register: registerUser } = useAuth()
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<RegisterForm>()
  const isMobile = useIsMobile()

  // Etapa 1: o convite. O formulário de cadastro só aparece depois que um
  // código válido é confirmado — assim ninguém preenche tudo para descobrir no
  // fim que não tinha convite.
  const [inviteCode, setInviteCode] = useState('')
  const [inviteOk, setInviteOk] = useState(false)
  const [checking, setChecking] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)

  const password = watch('password')

  const checkInvite = async (event: React.FormEvent) => {
    event.preventDefault()
    setChecking(true)
    setInviteError(null)

    try {
      const { data } = await api.post('/auth/verify-invite', { code: inviteCode })
      // Passa a usar a forma canônica devolvida pelo servidor.
      setInviteCode(data.code)
      setInviteOk(true)
    } catch (error: any) {
      setInviteError(error.response?.data?.message || 'Não foi possível verificar o código.')
    } finally {
      setChecking(false)
    }
  }

  const onSubmit = async (data: RegisterForm) => {
    try {
      await registerUser({
        name: data.name,
        username: data.username,
        email: data.email,
        password: data.password,
        inviteCode
      })
    } catch (error: any) {
      // Se o código foi usado por outra pessoa entre a conferência e o envio,
      // volta para a etapa do convite em vez de deixar o formulário travado.
      if (error.response?.data?.message?.includes('convite')) {
        setInviteOk(false)
        setInviteError(error.response.data.message)
      }
    }
  }

  return (
    <div className={`min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-800 ${isMobile ? 'py-8 px-4' : 'py-12 px-4 sm:px-6 lg:px-8'}`}>
      <div className={`${isMobile ? 'w-full' : 'max-w-md w-full'} space-y-8`}>
        <div>
          <div className="flex justify-center mb-6">
            <Logo 
              size="2xl" 
              variant="primary" 
              className="hover:scale-110 transition-transform duration-300"
            />
          </div>
          <h2 className="text-center text-2xl font-bold text-gray-900 dark:text-gray-100">
            Crie sua conta
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
            {inviteOk
              ? 'Preencha os dados abaixo para se cadastrar'
              : 'O Lumio é por convite. Insira o código que você recebeu.'}
          </p>
        </div>

        {!inviteOk ? (
          <form className="mt-8 space-y-6" onSubmit={checkInvite}>
            <div>
              <label htmlFor="inviteCode" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Código de convite
              </label>
              <div className="mt-1 relative">
                <Ticket className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
                <input
                  id="inviteCode"
                  value={inviteCode}
                  onChange={(e) => { setInviteCode(e.target.value); setInviteError(null) }}
                  type="text"
                  autoFocus
                  autoComplete="off"
                  className="pl-10 input-field uppercase tracking-widest"
                  placeholder="XXXX-XXXX-XXXX"
                />
              </div>
              {inviteError && <p className="mt-1 text-sm text-red-600">{inviteError}</p>}
            </div>

            <button
              type="submit"
              disabled={checking || !inviteCode.trim()}
              className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {checking ? 'Verificando...' : 'Verificar código'}
            </button>

            <div className="text-center">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Já tem uma conta?{' '}
                <Link to="/login" className="font-medium text-primary-600 hover:text-primary-500">
                  Faça login
                </Link>
              </p>
            </div>
          </form>
        ) : (
        <form className="mt-8 space-y-6" onSubmit={handleSubmit(onSubmit)}>
          <div className="flex items-start gap-2 p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
            <Check className="w-4 h-4 shrink-0 mt-0.5 text-green-600 dark:text-green-400" />
            <div className="min-w-0">
              <p className="text-sm text-green-800 dark:text-green-300">
                Código válido! Faça seu cadastro.
              </p>
              <p className="text-sm text-green-700 dark:text-green-400 truncate">{inviteCode}</p>
            </div>
            <button
              type="button"
              onClick={() => { setInviteOk(false); setInviteError(null) }}
              className="ml-auto shrink-0 text-sm text-green-700 dark:text-green-400 underline"
            >
              Trocar
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Nome completo
              </label>
              <div className="mt-1 relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
                <input
                  {...register('name', { required: 'Nome é obrigatório' })}
                  type="text"
                  className="pl-10 input-field"
                  placeholder="Seu nome completo"
                />
              </div>
              {errors.name && (
                <p className="mt-1 text-sm text-red-600">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="username" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Nome de usuário
              </label>
              <div className="mt-1 relative">
                <AtSign className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
                <input
                  {...register('username', { 
                    required: 'Nome de usuário é obrigatório',
                    pattern: {
                      value: /^[a-zA-Z0-9_]+$/,
                      message: 'Apenas letras, números e underscore'
                    }
                  })}
                  type="text"
                  className="pl-10 input-field"
                  placeholder="seu_usuario"
                />
              </div>
              {errors.username && (
                <p className="mt-1 text-sm text-red-600">{errors.username.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Email
              </label>
              <div className="mt-1 relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
                <input
                  {...register('email', { 
                    required: 'Email é obrigatório',
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                      message: 'Email inválido'
                    }
                  })}
                  type="email"
                  className="pl-10 input-field"
                  placeholder="seu@email.com"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-sm text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Senha
              </label>
              <div className="mt-1 relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
                <input
                  {...register('password', { 
                    required: 'Senha é obrigatória',
                    minLength: {
                      value: 6,
                      message: 'Senha deve ter pelo menos 6 caracteres'
                    }
                  })}
                  type={showPassword ? 'text' : 'password'}
                  className="pl-10 pr-10 input-field"
                  placeholder="Sua senha"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-sm text-red-600">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Confirmar senha
              </label>
              <div className="mt-1 relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
                <input
                  {...register('confirmPassword', { 
                    required: 'Confirmação de senha é obrigatória',
                    validate: value => value === password || 'Senhas não coincidem'
                  })}
                  type={showConfirmPassword ? 'text' : 'password'}
                  className="pl-10 pr-10 input-field"
                  placeholder="Confirme sua senha"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="mt-1 text-sm text-red-600">{errors.confirmPassword.message}</p>
              )}
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Criando conta...' : 'Criar conta'}
            </button>
          </div>

          <div className="text-center">
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Já tem uma conta?{' '}
              <Link to="/login" className="font-medium text-primary-600 hover:text-primary-500">
                Faça login
              </Link>
            </p>
          </div>
        </form>
        )}
      </div>
    </div>
  )
}

export default Register
