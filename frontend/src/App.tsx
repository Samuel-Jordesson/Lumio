import { Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { SocketProvider } from './contexts/SocketContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { CallProvider } from './contexts/CallContext'
import { VoiceRoomProvider } from './contexts/VoiceRoomContext'
import CallOverlay from './components/CallOverlay'
import VoiceRoomPanel from './components/VoiceRoomPanel'
import PrivateRoute from './components/PrivateRoute'
import AdminRoute from './components/AdminRoute'
import GlobalChat from './pages/GlobalChat'
import Settings from './pages/Settings'
import Layout from './components/Layout'
import PWAInstallPrompt from './components/PWAInstallPrompt'
import Login from './pages/Login'
import Register from './pages/Register'
import Feed from './pages/Feed'
import Profile from './pages/Profile'
import Messages from './pages/Messages'
import Explore from './pages/Explore'
import AdminUsers from './pages/AdminUsers'
import AdminInvites from './pages/AdminInvites'
import ErrorBoundary from './components/ErrorBoundary'

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ThemeProvider>
        <SocketProvider>
        <CallProvider>
        <VoiceRoomProvider>
          <Routes>
            {/* Rotas públicas */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            
            {/* Rotas privadas */}
            <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
              <Route index element={<Feed />} />
              <Route path="profile/:username" element={<Profile />} />
              <Route path="messages" element={<Messages />} />
              <Route path="chat" element={<GlobalChat />} />
              <Route path="settings" element={<Settings />} />
              <Route path="explore" element={<Explore />} />
              <Route path="admin/usuarios" element={<AdminRoute><AdminUsers /></AdminRoute>} />
              <Route path="admin/convites" element={<AdminRoute><AdminInvites /></AdminRoute>} />
            </Route>
          </Routes>
          
          {/* Chamada fica fora das rotas: continua ativa ao navegar. */}
          <CallOverlay />
          <VoiceRoomPanel />

          {/* PWA Install Prompt */}
          <PWAInstallPrompt />
        </VoiceRoomProvider>
        </CallProvider>
        </SocketProvider>
        </ThemeProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
