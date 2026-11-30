import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import {
  AuthContext,
  type AuthContextValue,
  type ContributorRequest,
  type ContributorRequestStatus,
  type Profile,
  type Role,
  type SignUpInput,
} from './auth'

export type { AuthContextValue, ContributorRequest, ContributorRequestStatus, Profile, Role, SignUpInput } from './auth'

type Result = { error: string | null }

const ROLES: readonly Role[] = ['student', 'contributor', 'admin']
const REQUEST_STATUSES: readonly ContributorRequestStatus[] = ['pending', 'approved', 'rejected']

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Incorrect email or password.'
  if (m.includes('email not confirmed')) return 'Please confirm your email address first. Check your inbox for the link.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a few minutes and try again.'
  if (m.includes('same as the old') || m.includes('should be different'))
    return 'Choose a password that is different from your current one.'
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Could not reach the server. Check your connection and try again.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [contributorRequest, setContributorRequest] = useState<ContributorRequest | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setSessionLoading(false)
    })
    // Keep this callback synchronous: no Supabase calls inside it.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setSessionLoading(false)
    })
    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user.id ?? null

  const loadProfile = useCallback(async (uid: string) => {
    const [profileRes, requestRes] = await Promise.all([
      supabase.from('profiles').select('id, full_name, role, is_active').eq('id', uid).maybeSingle(),
      supabase
        .from('contributor_requests')
        .select('id, status, rejection_reason, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    if (profileRes.error || !profileRes.data) {
      setProfile(null)
      setProfileError(
        profileRes.error ? 'Could not load your profile. Please try again.' : 'Your profile was not found.',
      )
    } else {
      const p = profileRes.data
      setProfile({
        id: p.id,
        full_name: p.full_name,
        role: ROLES.includes(p.role as Role) ? (p.role as Role) : 'student',
        is_active: p.is_active,
      })
      setProfileError(null)
    }

    const r = requestRes.data
    setContributorRequest(
      r && REQUEST_STATUSES.includes(r.status as ContributorRequestStatus)
        ? { ...r, status: r.status as ContributorRequestStatus }
        : null,
    )
    setLoadedFor(uid)
  }, [])

  useEffect(() => {
    if (userId) void loadProfile(userId)
  }, [userId, loadProfile])

  // Only expose data loaded for the current user (masks stale state after sign-out/switch).
  const current = userId !== null && loadedFor === userId
  const activeProfile = current ? profile : null
  const activeRequest = current ? contributorRequest : null
  const activeProfileError = current ? profileError : null

  const refreshProfile = useCallback(async () => {
    if (userId) await loadProfile(userId)
  }, [userId, loadProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error) return { error: null }
    const emailNotConfirmed =
      error.code === 'email_not_confirmed' || error.message.toLowerCase().includes('email not confirmed')
    return { error: friendlyAuthError(error.message), emailNotConfirmed }
  }, [])

  const resendConfirmation = useCallback(async (email: string): Promise<Result> => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const signUp = useCallback(async (input: SignUpInput) => {
    // Role is never sent: the database always creates a student profile.
    // wants_contributor only opens a pending request for admin review.
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: input.fullName,
          wants_contributor: input.wantsContributor ? 'true' : 'false',
          contributor_message: input.wantsContributor ? (input.contributorMessage ?? '') : '',
        },
      },
    })
    if (error) return { error: friendlyAuthError(error.message), needsEmailConfirmation: false }
    return { error: null, needsEmailConfirmation: !data.session }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const resetPassword = useCallback(async (email: string): Promise<Result> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const updatePassword = useCallback(async (password: string): Promise<Result> => {
    const { error } = await supabase.auth.updateUser({ password })
    return { error: error ? friendlyAuthError(error.message) : null }
  }, [])

  const requestContributorAccess = useCallback(
    async (message: string): Promise<Result> => {
      if (!userId) return { error: 'Please sign in first.' }
      const { error } = await supabase
        .from('contributor_requests')
        .insert({ user_id: userId, message: message || null })
      if (error) {
        if (error.code === '23505') return { error: 'You already have a pending request.' }
        return { error: 'Could not submit your request. Please try again.' }
      }
      await loadProfile(userId)
      return { error: null }
    },
    [userId, loadProfile],
  )

  const loading = sessionLoading || (userId !== null && loadedFor !== userId)

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile: activeProfile,
      role: activeProfile?.role ?? null,
      contributorRequest: activeRequest,
      loading,
      profileError: activeProfileError,
      signIn,
      resendConfirmation,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      requestContributorAccess,
      refreshProfile,
    }),
    [
      session,
      activeProfile,
      activeRequest,
      loading,
      activeProfileError,
      signIn,
      resendConfirmation,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      requestContributorAccess,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
