import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore, type Role } from '@/stores/auth'

interface Props {
  roles?: Role[]
}

const ROLE_HOME: Record<Role, string> = {
  admin: '/admin',
  manager: '/manager',
  teacher: '/teacher',
  student: '/student',
}

export default function RoleGuard({ roles }: Props) {
  const { user, token } = useAuthStore()

  if (!token || !user) return <Navigate to="/login" replace />

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role]} replace />
  }

  return <Outlet />
}
