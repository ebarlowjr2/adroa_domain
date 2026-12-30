import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { isExistingAccount, EXISTING_ACCOUNT_MESSAGE } from '@/lib/existing-account'
import type { Organization, OrganizationMember } from '@/lib/types'

interface AuthState {
  user: User | null
  session: Session | null
  organization: Organization | null
  membership: OrganizationMember | null
  loading: boolean
}

interface AuthContextType extends AuthState {
  signUp: (email: string, password: string, orgName: string, firstName: string, lastName: string, companySize: string, plan: string, captchaToken?: string) => Promise<{ error: string | null; needsConfirmation?: boolean }>
  signIn: (email: string, password: string, captchaToken?: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshOrg: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// Creates the organization and the owner membership atomically via a
// SECURITY DEFINER RPC (see supabase/create_organization_rpc.sql). This avoids
// the RLS read-back problem of insert().select() and de-duplicates the slug.
// The RPC is idempotent: if the user already belongs to an org it returns it.
async function createOrganization(orgName: string, plan: string): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('create_organization', {
    org_name: orgName,
    org_plan: plan,
  })

  if (error) return { error: error.message }

  return { error: null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    organization: null,
    membership: null,
    loading: true,
  })

  const loadOrgData = useCallback(async (userId: string) => {
    try {
      const { data: member } = await supabase
        .from('organization_members')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .single()

      if (member) {
        const { data: org } = await supabase
          .from('organizations')
          .select('*')
          .eq('id', member.org_id)
          .single()

        setState(prev => ({
          ...prev,
          organization: org as Organization | null,
          membership: member as OrganizationMember,
          loading: false,
        }))
      } else {
        setState(prev => ({ ...prev, loading: false }))
      }
    } catch {
      setState(prev => ({ ...prev, loading: false }))
    }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setState(prev => ({ ...prev, user: session?.user ?? null, session }))
      if (session?.user) {
        loadOrgData(session.user.id)
      } else {
        setState(prev => ({ ...prev, loading: false }))
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      setState(prev => ({
        ...prev,
        user: session?.user ?? null,
        session,
        // On a fresh sign-in, hold routing until we know whether this user
        // runs an organization (admin) or is an employee.
        loading: event === 'SIGNED_IN' && !!session?.user && !prev.organization ? true : prev.loading,
      }))
      if (session?.user) {
        try {
          if (event === 'SIGNED_IN') {
            const { data: existingMember } = await supabase
              .from('organization_members')
              .select('id')
              .eq('user_id', session.user.id)
              .maybeSingle()

            if (!existingMember) {
              const meta = session.user.user_metadata
              if (meta?.org_name) {
                await createOrganization(
                  meta.org_name as string,
                  (meta.plan as string) || 'free'
                )
              }
            }
          }
          loadOrgData(session.user.id)
        } catch {
          setState(prev => ({ ...prev, loading: false }))
        }
      } else {
        setState(prev => ({
          ...prev,
          organization: null,
          membership: null,
          loading: false,
        }))
      }
    })

    return () => subscription.unsubscribe()
  }, [loadOrgData])

  const signUp = async (
    email: string,
    password: string,
    orgName: string,
    firstName: string,
    lastName: string,
    _companySize: string,
    plan: string,
    captchaToken?: string
  ) => {
    let authData, authError
    try {
      const siteUrl = window.location.origin
      const result = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName,
            last_name: lastName,
            org_name: orgName,
            plan,
          },
          emailRedirectTo: `${siteUrl}/org/confirm`,
          captchaToken,
        },
      })
      authData = result.data
      authError = result.error
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Signup failed. Please try again.' }
    }

    if (authError) return { error: authError.message }
    if (!authData?.user) return { error: 'Signup failed. Please try again.' }
    if (isExistingAccount(authData.user)) return { error: EXISTING_ACCOUNT_MESSAGE }

    // Check if the user's email is confirmed (auto-confirm may be off)
    const session = authData.session
    if (!session) {
      // No session means email confirmation is required.
      // Org details are stored in user metadata and the org is created on first
      // sign-in by the SIGNED_IN handler in onAuthStateChange.
      return { error: null, needsConfirmation: true }
    }

    // Session exists — email was auto-confirmed. The org is created by the
    // SIGNED_IN handler (single creation path) to avoid a duplicate-insert race.
    return { error: null }
  }

  const signIn = async (email: string, password: string, captchaToken?: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
      if (error) return { error: error.message }
      return { error: null }
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Sign in failed. Please try again.' }
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setState({
      user: null,
      session: null,
      organization: null,
      membership: null,
      loading: false,
    })
  }

  const refreshOrg = async () => {
    if (state.user) {
      await loadOrgData(state.user.id)
    }
  }

  return (
    <AuthContext.Provider value={{ ...state, signUp, signIn, signOut, refreshOrg }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
