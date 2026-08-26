import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

/**
 * Só deixa passar quem é administrador.
 *
 * É apenas conveniência de navegação: o que realmente protege as ações é o
 * `requireAdmin` no servidor. Esconder a tela sem checar no backend não seria
 * proteção nenhuma, já que qualquer pessoa pode chamar a API direto.
 */
const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdmin, isLoading } = useAuth()

  // Enquanto o /auth/me não voltou ainda não se sabe o papel; redirecionar
  // aqui expulsaria o admin da própria página ao recarregar.
  if (isLoading) return null

  if (!isAdmin) return <Navigate to="/" replace />

  return <>{children}</>
}

export default AdminRoute
