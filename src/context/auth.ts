import type { Session, User } from '@supabase/supabase-js'
import { createContext } from 'react'

export type Role = 'student' | 'contributor' | 'admin'
export type ContributorRequestStatus = 'pending' | 'approved' | 'rejected'

export interface Profile {
  id: string
  full_name: string | null
  role: Role
  is_active: boolean
}

export interface ContributorRequest {
  id: string
  status: ContributorRequestStatus
  rejection_reason: string | null
  created_at: string
}

export interface SignUpInput {
  email: string
  password: string
  fullName: string
  wantsContributor: boolean
  contributorMessage?: string
}

type Result = { error: string | null }

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  role: Role | null
  contributorRequest: ContributorRequest | null
  /** True until the session and (if signed in) the profile have loaded. */
  loading: boolean
  profileError: string | null
  /** `emailNotConfirmed` lets the login screen offer to resend the confirmation email. */
  signIn: (email: string, password: string) => Promise<Result & { emailNotConfirmed?: boolean }>
  resendConfirmation: (email: string) => Promise<Result>
  signUp: (input: SignUpInput) => Promise<Result & { needsEmailConfirmation: boolean }>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<Result>
  updatePassword: (password: string) => Promise<Result>
  requestContributorAccess: (message: string) => Promise<Result>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
