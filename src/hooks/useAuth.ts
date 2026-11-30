import { useContext } from 'react'
import { AuthContext, type AuthContextValue, type Role } from '../context/auth'

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** Default landing page for each role. */
export function homePathFor(role: Role | null): string {
  // Admin overview is built in Session 15; the approval queue is the working landing page.
  if (role === 'admin') return '/admin/approvals'
  if (role === 'contributor') return '/contributor'
  return '/dashboard'
}
