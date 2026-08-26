import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import MobileHeader from './MobileHeader'
import MobileBottomNav from './MobileBottomNav'
import { useState, useEffect } from 'react'
import CreatePost from './CreatePost'
import useIsMobile from '../hooks/useIsMobile'
import useXpSync from '../hooks/useXpSync'

const Layout = () => {
  const [showCreatePost, setShowCreatePost] = useState(false)

  // Preferência de layout deste dispositivo (uma tela grande pode querer o menu
  // aberto e um notebook não), por isso fica no localStorage e não no perfil.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('lumio-sidebar-collapsed') === 'true'
    } catch {
      return false
    }
  })

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current
      try {
        localStorage.setItem('lumio-sidebar-collapsed', String(next))
      } catch {
        // storage bloqueado: vale só nesta sessão
      }
      return next
    })
  }
  const [isLoading, setIsLoading] = useState(true)
  const isMobile = useIsMobile()

  // O Layout envolve todas as telas logadas: é o lugar natural para escutar os
  // pontos, que podem chegar em qualquer uma delas.
  useXpSync()

  // Aguardar detecção de mobile para evitar flash
  useEffect(() => {
    setIsLoading(false)
  }, [])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-gray-900 flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <img 
            src="/noBgColor.png" 
            alt="Lumio" 
            className="w-12 h-12"
          />
          <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white dark:bg-gray-900">
      {/* Desktop Layout */}
      {!isMobile && (
        <>
          <Header sidebarCollapsed={collapsed} />
          <div className="flex">
            <Sidebar
              onNewPost={() => setShowCreatePost(true)}
              collapsed={collapsed}
              onToggleCollapsed={toggleCollapsed}
            />
            {/* O header tem altura fixa h-20 (80px); pt-24 = esses 80px mais
                16px de respiro. Páginas que precisam encostar no header (o chat)
                cancelam esse respiro com -mt-4. px/pb separados para não depender
                da ordem entre `p-6` e `pt-*` no CSS gerado. */}
            <main
              className={`flex-1 ${
                collapsed ? 'ml-20' : 'ml-64'
              } pt-24 px-6 pb-6 transition-[margin] duration-200 ease-out motion-reduce:transition-none`}
            >
              <Outlet />
            </main>
          </div>
        </>
      )}

      {/* Mobile Layout */}
      {isMobile && (
        <>
          <MobileHeader />
          {/* MobileHeader tem altura fixa h-16 (64px); pt-20 = esses 64px mais
              16px de respiro, que as páginas cancelam com -mt-4 quando querem
              encostar. pb-20 reserva a barra inferior (64px). */}
          <main className="pt-20 pb-20 px-4">
            <Outlet />
          </main>
          <MobileBottomNav />
        </>
      )}


      {showCreatePost && (
        <CreatePost
          onClose={() => setShowCreatePost(false)}
          onSuccess={() => setShowCreatePost(false)}
        />
      )}
    </div>
  )
}

export default Layout
