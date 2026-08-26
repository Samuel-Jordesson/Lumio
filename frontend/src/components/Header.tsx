import { useAuth } from '../contexts/AuthContext'
import { Settings } from 'lucide-react'
import { Link } from 'react-router-dom'
import SearchBar from './SearchBar'
import NotificationBell from './NotificationBell'
import Avatar from './Avatar'

interface HeaderProps {
  sidebarCollapsed: boolean
}

const Header: React.FC<HeaderProps> = ({ sidebarCollapsed }) => {
  const { user } = useAuth()

  // Começa em left-64 porque a sidebar agora vai do topo ao rodapé e leva a
  // logo. z-30 fica abaixo dela.
  return (
    <header
      className={`fixed top-0 ${
        sidebarCollapsed ? 'left-20' : 'left-64'
      } right-0 h-20 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-6 z-30 transition-[left] duration-200 ease-out motion-reduce:transition-none`}
    >
      <div className="flex items-center justify-between h-full">
        <SearchBar
          placeholder="Pesquisar usuários..."
          className="w-80"
        />
        
        <div className="flex items-center space-x-2">
          {/* Um sino só: notificações. Ativar/testar notificações virou uma
              seção dentro de Configurações. */}
          <NotificationBell />

          <Link
            to="/settings"
            className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 rounded-lg"
            title="Configurações"
          >
            <Settings className="w-5 h-5" />
          </Link>

          <div className="flex items-center space-x-3 pl-2">
            <Avatar name={user?.name} src={user?.avatar} size={36} />
            <div className="hidden md:block leading-tight">
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{user?.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">@{user?.username}</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}

export default Header
