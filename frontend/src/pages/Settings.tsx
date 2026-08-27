import { useState } from 'react'
import { useMutation, useQueryClient } from 'react-query'
import { api } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { Lock, Mail, User, Eye, EyeOff, Bell, LogOut, Palette, Check, Video, Ban } from 'lucide-react'
import useIsMobile from '../hooks/useIsMobile'
import ConfirmDialog from '../components/ConfirmDialog'
import { useTheme, Theme } from '../contexts/ThemeContext'
import NotificationSettings from '../components/NotificationSettings'
import MediaPermissions from '../components/MediaPermissions'
import BlockedUsers from '../components/BlockedUsers'
import toast from 'react-hot-toast'

interface PasswordForm {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

interface EmailForm {
  newEmail: string
  password: string
}

interface UsernameForm {
  newUsername: string
  password: string
}

type Section = 'password' | 'email' | 'username' | 'notifications' | 'theme' | 'media' | 'blocked'

const SECTIONS = [
  { key: 'password', label: 'Senha', icon: Lock },
  { key: 'email', label: 'Email', icon: Mail },
  { key: 'username', label: 'Usuário', icon: User },
  { key: 'notifications', label: 'Notificações', icon: Bell },
  { key: 'theme', label: 'Tema', icon: Palette },
  { key: 'media', label: 'Chamadas', icon: Video },
  { key: 'blocked', label: 'Bloqueados', icon: Ban }
] as const

const THEMES: { key: Theme; label: string; description: string; swatch: string }[] = [
  {
    key: 'light',
    label: 'Claro',
    description: 'Fundo branco, o padrão do Lumio.',
    swatch: 'bg-white border-gray-300'
  },
  {
    key: 'dark',
    label: 'Escuro',
    description: 'Fundo escuro, mais confortável à noite.',
    swatch: 'bg-gray-900 border-gray-700'
  },
  {
    key: 'mono',
    label: 'Preto e branco',
    description: 'Fundo preto, texto e ícones brancos. Sem cor nenhuma, nem nas fotos e avatares.',
    // Meia amostra preta e meia branca, para o nome do tema ficar óbvio.
    swatch: 'bg-gradient-to-r from-black to-white border-gray-400'
  },
  {
    key: 'hacker',
    label: 'Hacker',
    description: 'Terminal: fundo preto, fonte de tela, sem ícones e sem cantos arredondados.',
    swatch: 'bg-black border-green-500'
  }
]

const Settings = () => {
  const [activeSection, setActiveSection] = useState<Section>('password')
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
    email: false,
    username: false
  })

  const [passwordForm, setPasswordForm] = useState<PasswordForm>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })

  const [emailForm, setEmailForm] = useState<EmailForm>({
    newEmail: '',
    password: ''
  })

  const [usernameForm, setUsernameForm] = useState<UsernameForm>({
    newUsername: '',
    password: ''
  })

  const { user, logout } = useAuth()
  const queryClient = useQueryClient()
  const isMobile = useIsMobile()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const { theme, setTheme } = useTheme()

  // Mutations
  const changePasswordMutation = useMutation(
    async (data: { currentPassword: string; newPassword: string }) => {
      const response = await api.put('/users/change-password', data)
      return response.data
    },
    {
      onSuccess: () => {
        toast.success('Senha alterada com sucesso!')
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      },
      onError: (error: any) => {
        toast.error(error.response?.data?.message || 'Erro ao alterar senha')
      }
    }
  )

  const changeEmailMutation = useMutation(
    async (data: { newEmail: string; password: string }) => {
      const response = await api.put('/users/change-email', data)
      return response.data
    },
    {
      onSuccess: () => {
        toast.success('Email alterado com sucesso!')
        setEmailForm({ newEmail: '', password: '' })
        queryClient.invalidateQueries('user')
      },
      onError: (error: any) => {
        toast.error(error.response?.data?.message || 'Erro ao alterar email')
      }
    }
  )

  const changeUsernameMutation = useMutation(
    async (data: { newUsername: string; password: string }) => {
      const response = await api.put('/users/change-username', data)
      return response.data
    },
    {
      onSuccess: () => {
        toast.success('Username alterado com sucesso!')
        setUsernameForm({ newUsername: '', password: '' })
        queryClient.invalidateQueries('user')
      },
      onError: (error: any) => {
        toast.error(error.response?.data?.message || 'Erro ao alterar username')
      }
    }
  )

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('As senhas não coincidem')
      return
    }
    if (passwordForm.newPassword.length < 6) {
      toast.error('A nova senha deve ter pelo menos 6 caracteres')
      return
    }
    changePasswordMutation.mutate({
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword
    })
  }

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(emailForm.newEmail)) {
      toast.error('Email inválido')
      return
    }
    changeEmailMutation.mutate(emailForm)
  }

  const handleUsernameSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (usernameForm.newUsername.length < 3) {
      toast.error('Username deve ter pelo menos 3 caracteres')
      return
    }
    if (!/^[a-zA-Z0-9_]+$/.test(usernameForm.newUsername)) {
      toast.error('Username deve conter apenas letras, números e underscore')
      return
    }
    changeUsernameMutation.mutate(usernameForm)
  }

  const togglePasswordVisibility = (field: keyof typeof showPasswords) => {
    setShowPasswords(prev => ({ ...prev, [field]: !prev[field] }))
  }

  // Mesmo layout do chat geral: o menu da página encosta na sidebar principal
  // e o conteúdo ocupa todo o resto da largura.
  return (
    <div
      className={`${
        isMobile ? '-mx-4 -mt-4 -mb-20 h-[calc(100vh-128px)]' : '-mx-6 -mt-4 -mb-6 h-[calc(100vh-80px)]'
      } flex bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800`}
    >
      {/* No mobile o menu vira uma faixa rolável no topo, porque não há largura
          para as duas colunas. */}
      <div className={isMobile ? 'flex-1 flex flex-col min-w-0' : 'contents'}>
        <nav
          className={
            isMobile
              ? 'flex gap-1 overflow-x-auto px-2 py-2 border-b border-gray-200 dark:border-gray-800'
              : 'w-72 shrink-0 p-2 border-r border-gray-200 dark:border-gray-800 space-y-1 overflow-y-auto'
          }
        >
          {SECTIONS.map((section) => (
            <button
              key={section.key}
              onClick={() => setActiveSection(section.key)}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-body-sm whitespace-nowrap ${
                isMobile ? '' : 'w-full text-left'
              } ${
                activeSection === section.key
                  ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 font-medium'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              <section.icon className="w-4 h-4 shrink-0" />
              <span>{section.label}</span>
            </button>
          ))}

          <button
            onClick={() => setConfirmLogout(true)}
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-body-sm whitespace-nowrap text-red-600 hover:bg-red-50 ${
              isMobile ? '' : 'w-full text-left'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sair</span>
          </button>
        </nav>

        <div className="flex-1 min-w-0 overflow-y-auto px-6 py-5">
          {/* A coluna é larga, mas o formulário fica limitado: campos de senha
              esticados por toda a tela são desconfortáveis de preencher. */}
          <div className="max-w-xl">
            <h1 className="text-heading-sm text-gray-900 dark:text-gray-100 mb-5">Configurações</h1>
            {/* Alterar Senha */}
            {activeSection === 'password' && (
              <div className="h-full flex flex-col">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Alterar Senha</h3>
                <form onSubmit={handlePasswordSubmit} className="flex-1 flex flex-col space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Senha Atual
                    </label>
                    <div className="relative">
                      <input
                        type={showPasswords.current ? 'text' : 'password'}
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm(prev => ({ ...prev, currentPassword: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => togglePasswordVisibility('current')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                      >
                        {showPasswords.current ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Nova Senha
                    </label>
                    <div className="relative">
                      <input
                        type={showPasswords.new ? 'text' : 'password'}
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm(prev => ({ ...prev, newPassword: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => togglePasswordVisibility('new')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                      >
                        {showPasswords.new ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Confirmar Nova Senha
                    </label>
                    <div className="relative">
                      <input
                        type={showPasswords.confirm ? 'text' : 'password'}
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => togglePasswordVisibility('confirm')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                      >
                        {showPasswords.confirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex-1"></div>

                  <button
                    type="submit"
                    disabled={changePasswordMutation.isLoading}
                    className="w-full bg-primary-600 text-white py-2 px-4 rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {changePasswordMutation.isLoading ? 'Alterando...' : 'Alterar Senha'}
                  </button>
                </form>
              </div>
            )}

            {/* Alterar Email */}
            {activeSection === 'email' && (
              <div className="h-full flex flex-col">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Alterar Email</h3>
                <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Email atual:</p>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{user?.email}</p>
                </div>
                
                <form onSubmit={handleEmailSubmit} className="flex-1 flex flex-col space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Novo Email
                    </label>
                    <input
                      type="email"
                      value={emailForm.newEmail}
                      onChange={(e) => setEmailForm(prev => ({ ...prev, newEmail: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Senha Atual (para confirmar)
                    </label>
                    <div className="relative">
                      <input
                        type={showPasswords.email ? 'text' : 'password'}
                        value={emailForm.password}
                        onChange={(e) => setEmailForm(prev => ({ ...prev, password: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => togglePasswordVisibility('email')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                      >
                        {showPasswords.email ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex-1"></div>

                  <button
                    type="submit"
                    disabled={changeEmailMutation.isLoading}
                    className="w-full bg-primary-600 text-white py-2 px-4 rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {changeEmailMutation.isLoading ? 'Alterando...' : 'Alterar Email'}
                  </button>
                </form>
              </div>
            )}

            {/* Alterar Username */}
            {activeSection === 'username' && (
              <div className="h-full flex flex-col">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Alterar @</h3>
                <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Username atual:</p>
                  <p className="font-medium text-gray-900 dark:text-gray-100">@{user?.username}</p>
                </div>
                
                <form onSubmit={handleUsernameSubmit} className="flex-1 flex flex-col space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Novo Username
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500 dark:text-gray-400">@</span>
                      <input
                        type="text"
                        value={usernameForm.newUsername}
                        onChange={(e) => setUsernameForm(prev => ({ ...prev, newUsername: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') }))}
                        className="w-full pl-8 pr-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder="novo_username"
                        required
                        minLength={3}
                        maxLength={20}
                      />
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Apenas letras, números e underscore. 3-20 caracteres.
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Senha Atual (para confirmar)
                    </label>
                    <div className="relative">
                      <input
                        type={showPasswords.username ? 'text' : 'password'}
                        value={usernameForm.password}
                        onChange={(e) => setUsernameForm(prev => ({ ...prev, password: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => togglePasswordVisibility('username')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
                      >
                        {showPasswords.username ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex-1"></div>

                  <button
                    type="submit"
                    disabled={changeUsernameMutation.isLoading}
                    className="w-full bg-primary-600 text-white py-2 px-4 rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {changeUsernameMutation.isLoading ? 'Alterando...' : 'Alterar Username'}
                  </button>
                </form>
              </div>
            )}

            {/* Notificações */}
            {activeSection === 'notifications' && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Notificações</h3>
                <NotificationSettings />
              </div>
            )}

            {/* Câmera e microfone */}
            {activeSection === 'media' && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Chamadas</h3>
                <p className="text-body-sm text-gray-500 dark:text-gray-400 mb-4">
                  Permissões de microfone e câmera usadas nas chamadas de voz e vídeo.
                </p>
                <MediaPermissions />
              </div>
            )}

            {activeSection === 'blocked' && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Bloqueados</h3>
                <p className="text-body-sm text-gray-500 dark:text-gray-400 mb-4">
                  Pessoas bloqueadas não trocam mensagens com você, em nenhum dos dois sentidos.
                </p>
                <BlockedUsers />
              </div>
            )}

            {/* Tema */}
            {activeSection === 'theme' && (
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Tema</h3>
                <p className="text-body-sm text-gray-500 dark:text-gray-400 mb-4">
                  A escolha fica salva na sua conta e vale em qualquer dispositivo.
                </p>

                <div className="space-y-2">
                  {THEMES.map((option) => (
                    <button
                      key={option.key}
                      onClick={() => setTheme(option.key)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left ${
                        theme === option.key
                          ? 'border-primary-600 bg-primary-50 dark:bg-primary-600/10'
                          : 'border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                    >
                      <span className={`w-9 h-9 rounded-lg border shrink-0 ${option.swatch}`} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-body-sm font-medium text-gray-900 dark:text-gray-100">
                          {option.label}
                        </span>
                        <span className="block text-caption">{option.description}</span>
                      </span>
                      {theme === option.key && (
                        <Check className="w-5 h-5 shrink-0 text-primary-600" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Sair da conta?"
        description="Você precisará entrar de novo para acessar o Lumio."
        confirmText="Sair"
        cancelText="Cancelar"
        onConfirm={logout}
        onClose={() => setConfirmLogout(false)}
      />
    </div>
  )
}

export default Settings
