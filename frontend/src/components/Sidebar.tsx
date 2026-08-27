import { NavLink, Link } from 'react-router-dom'
import { Home, User, MessageCircle, Compass, Plus, Globe, Settings, PanelLeftClose, PanelLeftOpen, Users, Ticket } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import Logo from './Logo'
import useUnreadMessages from '../hooks/useUnreadMessages'

interface SidebarProps {
  onNewPost: () => void
  collapsed: boolean
  onToggleCollapsed: () => void
}

const Sidebar: React.FC<SidebarProps> = ({ onNewPost, collapsed, onToggleCollapsed }) => {
  const { user, isAdmin } = useAuth()
  const unreadMessages = useUnreadMessages()

  const navItems = [
    { path: '/', icon: Home, label: 'Início' },
    { path: '/explore', icon: Compass, label: 'Explorar' },
    { path: '/messages', icon: MessageCircle, label: 'Mensagens', badge: unreadMessages },
    { path: '/chat', icon: Globe, label: 'Chat geral' },
    { path: `/profile/${user?.username}`, icon: User, label: 'Perfil' },
    { path: '/settings', icon: Settings, label: 'Configurações' },
  ]

  // Abas que só existem para administradores. A separação visual deixa claro
  // que são ferramentas de moderação, não navegação comum.
  const adminItems = [
    { path: '/admin/usuarios', icon: Users, label: 'Usuários' },
    { path: '/admin/convites', icon: Ticket, label: 'Convites' },
  ]

  // A sidebar vai do topo ao rodapé (z-40, acima do header) e carrega a logo,
  // como no X. O header passa a começar depois dela (left-64).
  return (
    <aside
      className={`fixed left-0 top-0 ${
        collapsed ? 'w-20' : 'w-64'
      } bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 h-screen z-40 overflow-y-auto overflow-x-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none`}
    >
      <div className="px-2 py-2">
        {/* Recolhida, a logo sai: sobraria cortada em 80px de largura. */}
        <div className={`flex items-center h-20 mb-1 ${collapsed ? 'justify-center' : 'justify-between px-3'}`}>
          {!collapsed && (
            <Link to="/">
              <Logo size="xl" variant="primary" animated={false} className="cursor-pointer" />
            </Link>
          )}
          <button
            onClick={onToggleCollapsed}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            aria-expanded={!collapsed}
            className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
          </button>
        </div>

        {/* Item só ganha fundo no hover; o estado ativo é indicado pelo negrito,
            não por cor de fundo. rounded-xl é o mesmo raio dos cards do feed. */}
        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-4 py-3 rounded-xl text-xl text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 ${
                  collapsed ? 'justify-center px-0' : 'pl-3 pr-6'
                } ${isActive ? 'font-bold' : 'font-normal'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative shrink-0">
                    <item.icon className="w-6 h-6" strokeWidth={isActive ? 2.5 : 1.75} />
                    {!!item.badge && item.badge > 0 && (
                      // Sobre o ícone, e não ao lado do rótulo: assim continua
                      // visível com o menu recolhido, quando o texto some.
                      <span className="absolute -top-1 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[11px] font-semibold leading-none">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </span>
                  {!collapsed && <span>{item.label}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {isAdmin && (
          <>
            <div className="my-3 border-t border-gray-200 dark:border-gray-800" />
            {!collapsed && (
              <p className="px-3 pb-1 text-caption uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Administração
              </p>
            )}
            <nav className="space-y-1">
              {adminItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center gap-4 py-3 rounded-xl text-xl text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 ${
                      collapsed ? 'justify-center px-0' : 'pl-3 pr-6'
                    } ${isActive ? 'font-bold' : 'font-normal'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon className="w-6 h-6 shrink-0" strokeWidth={isActive ? 2.5 : 1.75} />
                      {!collapsed && <span>{item.label}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </>
        )}

        <button
          onClick={onNewPost}
          title={collapsed ? 'Novo Post' : undefined}
          aria-label="Novo Post"
          className="mt-4 w-full flex items-center justify-center gap-2 bg-primary-600 text-white py-3 rounded-xl text-base font-bold hover:bg-primary-700"
        >
          <Plus className="w-5 h-5 shrink-0" />
          {!collapsed && <span>Novo Post</span>}
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
