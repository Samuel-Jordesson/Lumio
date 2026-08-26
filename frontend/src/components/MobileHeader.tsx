import { useAuth } from '../contexts/AuthContext'
import { Menu, Settings } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import SearchBar from './SearchBar'
import Logo from './Logo'
import NotificationBell from './NotificationBell'
import Avatar from './Avatar'

interface MobileHeaderProps {
  showSearch?: boolean
  title?: string
  onMenuClick?: () => void
}

const MobileHeader: React.FC<MobileHeaderProps> = ({
  showSearch = true,
  title,
  onMenuClick
}) => {
  const { user, logout } = useAuth()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const navigate = useNavigate()

  return (
    <header className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-4 z-40 mobile-header">
      <div className="flex items-center justify-between h-full">
        {/* Logo ou título */}
        <div className="flex items-center space-x-3">
          {onMenuClick && (
            <button onClick={onMenuClick} className="p-1">
              <Menu className="w-6 h-6 text-gray-600 dark:text-gray-400" />
            </button>
          )}
          <div className="flex items-center">
            {title ? (
              <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h1>
            ) : (
              <Logo
                size="md"
                variant="primary"
                className="hover:scale-110 transition-transform duration-300 cursor-pointer"
              />
            )}
          </div>
        </div>

        {/* Barra de pesquisa (quando habilitada) */}
        {showSearch && (
          <div className="flex-1 mx-4 max-w-sm">
            <SearchBar 
              placeholder="Pesquisar..."
              className="w-full"
            />
          </div>
        )}

        {/* Ações do usuário */}
        <div className="flex items-center space-x-2">
          <NotificationBell />
          
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center space-x-2"
            >
              <Avatar name={user?.name} src={user?.avatar} size={32} />
            </button>
            
            {showUserMenu && (
              <>
                <div className="absolute right-0 top-10 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg shadow-lg py-2 min-w-[160px] z-50">
                  <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-800">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{user?.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">@{user?.username}</p>
                  </div>
                  <button
                    onClick={() => {
                      navigate(`/profile/${user?.username}`)
                      setShowUserMenu(false)
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    Ver perfil
                  </button>
                  <button
                    onClick={() => {
                      navigate('/settings')
                      setShowUserMenu(false)
                    }}
                    className="w-full flex items-center space-x-2 text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Configurações</span>
                  </button>
                  <button
                    onClick={() => {
                      logout()
                      setShowUserMenu(false)
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    Sair
                  </button>
                </div>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setShowUserMenu(false)}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

export default MobileHeader
