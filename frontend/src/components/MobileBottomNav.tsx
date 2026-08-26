import { NavLink } from 'react-router-dom'
import { Home, User, MessageCircle, Compass, Globe } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

const MobileBottomNav = () => {
  const { user } = useAuth()

  // O botão de post saiu daqui: o compositor agora fica no topo do feed, como
  // no desktop. A vaga foi para o Chat geral.
  const navItems = [
    { path: '/', icon: Home, label: 'Início' },
    { path: '/explore', icon: Compass, label: 'Explorar' },
    { path: '/chat', icon: Globe, label: 'Chat geral' },
    { path: '/messages', icon: MessageCircle, label: 'Mensagens' },
    { path: `/profile/${user?.username}`, icon: User, label: 'Perfil' }
  ]

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 z-50 mobile-bottom-nav">
      <div className="flex items-stretch justify-around py-1">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 px-1 py-2 min-w-0 flex-1 ${
                isActive
                  ? 'text-primary-600'
                  : 'text-gray-500 dark:text-gray-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className="w-6 h-6 shrink-0" strokeWidth={isActive ? 2.5 : 1.75} />
                <span className="text-[11px] leading-none truncate max-w-full">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export default MobileBottomNav
