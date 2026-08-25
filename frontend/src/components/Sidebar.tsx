import { NavLink, Link } from 'react-router-dom'
import { Home, User, MessageCircle, Compass, Plus, Globe, Settings } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import Logo from './Logo'

interface SidebarProps {
  onNewPost: () => void
}

const Sidebar: React.FC<SidebarProps> = ({ onNewPost }) => {
  const { user } = useAuth()

  const navItems = [
    { path: '/', icon: Home, label: 'Início' },
    { path: '/explore', icon: Compass, label: 'Explorar' },
    { path: '/messages', icon: MessageCircle, label: 'Mensagens' },
    { path: '/chat', icon: Globe, label: 'Chat geral' },
    { path: `/profile/${user?.username}`, icon: User, label: 'Perfil' },
    { path: '/settings', icon: Settings, label: 'Configurações' },
  ]

  // A sidebar vai do topo ao rodapé (z-40, acima do header) e carrega a logo,
  // como no X. O header passa a começar depois dela (left-64).
  return (
    <aside className="fixed left-0 top-0 w-64 bg-white border-r border-gray-200 h-screen z-40 overflow-y-auto">
      <div className="px-2 py-2">
        <Link to="/" className="flex items-center h-20 px-3 mb-1">
          <Logo size="xl" variant="primary" animated={false} className="cursor-pointer" />
        </Link>

        {/* Item só ganha fundo no hover; o estado ativo é indicado pelo negrito,
            não por cor de fundo. rounded-xl é o mesmo raio dos cards do feed. */}
        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-4 pl-3 pr-6 py-3 rounded-xl text-xl text-gray-900 hover:bg-gray-100 ${
                  isActive ? 'font-bold' : 'font-normal'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className="w-6 h-6 shrink-0" strokeWidth={isActive ? 2.5 : 1.75} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <button
          onClick={onNewPost}
          className="mt-4 w-full flex items-center justify-center gap-2 bg-primary-600 text-white py-3 rounded-xl text-base font-bold hover:bg-primary-700"
        >
          <Plus className="w-5 h-5" />
          <span>Novo Post</span>
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
