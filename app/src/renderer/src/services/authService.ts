import { authStorageKey, supabase } from './supabase'
import type { Session, User as SupabaseUser } from '@supabase/supabase-js'
import type { User } from '../types'
import {
  LOCAL_GUEST_EMAIL,
  LOCAL_GUEST_STORAGE_KEY,
  LOCAL_GUEST_USER_ID,
  isLocalGuestUser,
} from '../../../shared/localMode'
import { useUserStore } from '../stores/userStore'

import { syncService } from './syncService'

function buildGuestSupabaseUser(displayName: string, avatarUrl?: string | null): SupabaseUser {
  const now = new Date().toISOString()
  return {
    id: LOCAL_GUEST_USER_ID,
    app_metadata: { provider: 'local' },
    user_metadata: {
      display_name: displayName,
      avatar_url: avatarUrl ?? undefined,
    },
    aud: 'local',
    created_at: now,
    email: LOCAL_GUEST_EMAIL,
  } as SupabaseUser
}

function readStoredGuestMeta(): { enabled: boolean; displayName?: string } | null {
  try {
    const raw = localStorage.getItem(LOCAL_GUEST_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { enabled?: boolean; displayName?: string }
    return parsed?.enabled ? { enabled: true, displayName: parsed.displayName } : null
  } catch {
    return null
  }
}

export const authService = {
  async enterGuestMode(displayName?: string): Promise<SupabaseUser> {
    const stored = await window.api.auth.getStoredUser(LOCAL_GUEST_USER_ID).catch(() => null)
    const resolvedName =
      displayName?.trim() ||
      stored?.display_name ||
      readStoredGuestMeta()?.displayName ||
      'Local Writer'

    await window.api.auth.storeUser({
      id: LOCAL_GUEST_USER_ID,
      email: LOCAL_GUEST_EMAIL,
      displayName: resolvedName,
      avatarUrl: stored?.avatar_url ?? undefined,
    })

    try {
      localStorage.setItem(
        LOCAL_GUEST_STORAGE_KEY,
        JSON.stringify({ enabled: true, displayName: resolvedName })
      )
    } catch {
      // Ignore storage errors
    }

    return buildGuestSupabaseUser(resolvedName, stored?.avatar_url)
  },

  exitGuestMode(): void {
    try {
      localStorage.removeItem(LOCAL_GUEST_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  },
  async signIn(email: string, password: string) {
    // 1. Pre-flight check for rate limiting and lockouts
    const { data: checkData, error: checkError } = await supabase.rpc('check_login_attempt', { p_email: email })
    
    if (checkData) {
      const result = checkData as any
      if (!result.allowed) {
        if (result.reason === 'locked') {
          const err: any = new Error("This account has been locked for security. Please use the 'Forgot Password' link to reset your password and unlock your account.")
          err.status = 423
          throw err
        } else if (result.reason === 'delay') {
          const err: any = new Error("Too many failed attempts. Please try again later.")
          err.status = 429
          err.retryAfter = result.retry_after
          throw err
        }
      }
    }

    // 2. Attempt the actual sign in
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    
    if (error) {
      // 3. If it failed (e.g. invalid credentials), record the failure to increment the counter
      await supabase.rpc('record_failed_login', { p_email: email })
      throw error
    }

    // 4. If login was successful, clear the failure counter
    await supabase.rpc('clear_login_attempts', { p_email: email })

    let restoredFromCloud = false

    if (data.user) {
      // Store user in local SQLite
      await window.api.auth.storeUser({
        id: data.user.id,
        email: data.user.email!,
        displayName: data.user.user_metadata?.display_name,
        avatarUrl: data.user.user_metadata?.avatar_url,
      })

      // ── Smart cloud restore ─────────────────────────────────────────────
      // Check when the cloud backup was last uploaded
      const cloudInfo = await syncService.getCloudBackupInfo()

      if (cloudInfo?.updatedAt) {
        // Get the most recently modified book in local SQLite
        const localBooks = (await window.api.books.getAll(data.user.id)) as any[]
        const isEmpty = !localBooks || localBooks.length === 0

        // Restore ONLY if local DB is empty for this user AND contains no guest/foreign account data.
        // Otherwise preserve local data and let `performInitialPull` merge granular row changes safely.
        const canSafelyOverwriteDb = isEmpty && Boolean(await window.api.database.canAutoBackup(data.user.id))
        if (canSafelyOverwriteDb) {
          console.log('[Sync] Local database is empty — restoring from cloud backup.')
          try {
            const restoreResult = await syncService.restoreDatabaseFromCloud()
            if (restoreResult.success) {
              restoredFromCloud = true
            } else {
              console.warn('[Sync] Auto-restore returned failure:', restoreResult.error)
            }
          } catch (e) {
            // Not fatal — user keeps their local data
            console.warn('[Sync] Auto-restore threw, keeping local data:', e)
          }
        } else {
          console.log('[Sync] Local data or another account exists — skipping full DB restore to prevent data loss. Relying on granular sync.')
        }
      } else {
        // No cloud backup exists yet (brand new account or first-time backup pending)
        console.log('[Sync] No cloud backup found — skipping restore.')
      }
      // ── End smart cloud restore ─────────────────────────────────────────

    }

    return { ...data, restoredFromCloud }
  },

  async signUp(email: string, password: string, displayName?: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: 'wyt://auth/callback',
      },
    })
    if (error) throw error

    if (data.user) {
      await window.api.auth.storeUser({
        id: data.user.id,
        email: data.user.email!,
        displayName: displayName,
      })
    }

    return data
  },

  async signOut() {
    const activeUser = useUserStore.getState().user
    if (isLocalGuestUser(activeUser) || readStoredGuestMeta()) {
      this.exitGuestMode()
      if (!activeUser || isLocalGuestUser(activeUser)) return
    }
    if (!navigator.onLine && !window.api.isMock) {
      await supabase.auth.stopAutoRefresh()
      for (const suffix of ['-user', '-code-verifier', '']) localStorage.removeItem(authStorageKey + suffix)
      return
    }
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async getSession() {
    const { data: { session } } = await supabase.auth.getSession()
    return session
  },

  async getOfflineUser() {
    if (!window.api.isMock) {
      try {
        const session: Session | null = JSON.parse(localStorage.getItem(authStorageKey) ?? 'null')
        // Reuse the existing desktop session for SQLite only. Cloud calls still use Supabase.
        if (session?.access_token && session.refresh_token && session.user?.id) {
          const storedUser = await window.api.auth.getStoredUser(session.user.id)
          if (storedUser) return session.user
        }
      } catch {
        // Fall through to check local guest mode
      }
    }

    const guestMeta = readStoredGuestMeta()
    if (guestMeta?.enabled) {
      return await this.enterGuestMode(guestMeta.displayName)
    }
    return null
  },

  async getUser() {
    const { data: { user } } = await supabase.auth.getUser()
    return user
  },

  onAuthStateChange(callback: (event: string, user: import('@supabase/supabase-js').User | null) => void) {
    return supabase.auth.onAuthStateChange((event, session) => {
      callback(event, session?.user ?? null)
    })
  },

  async setSession(access_token: string, refresh_token: string) {
    return await supabase.auth.setSession({ access_token, refresh_token })
  },

  async resetPasswordForEmail(email: string) {
    return await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'wyt://auth/reset-password',
    })
  },

  async resendVerificationEmail(email: string) {
    const cleaned = email.trim()
    if (!cleaned) {
      return { data: null, error: new Error('Enter your email address to resend verification.') }
    }
    return await supabase.auth.resend({
      type: 'signup',
      email: cleaned,
      options: {
        emailRedirectTo: 'wyt://auth/callback',
      },
    })
  },

  async updatePassword(password: string) {
    return await supabase.auth.updateUser({ password })
  },

  async updateProfile(displayName: string) {
    const activeUser = useUserStore.getState().user
    if (isLocalGuestUser(activeUser)) {
      const cleaned = displayName.trim() || 'Local Writer'
      const updated = await window.api.auth.storeUser({
        id: LOCAL_GUEST_USER_ID,
        email: LOCAL_GUEST_EMAIL,
        displayName: cleaned,
      })
      try {
        localStorage.setItem(
          LOCAL_GUEST_STORAGE_KEY,
          JSON.stringify({ enabled: true, displayName: cleaned })
        )
      } catch {
        // Ignore storage errors
      }
      const nextUser = buildGuestSupabaseUser(cleaned, updated?.avatar_url)
      useUserStore.getState().setUser(nextUser)
      if (updated) useUserStore.getState().setLocalUser(updated)
      return { user: nextUser }
    }

    const { data, error } = await supabase.auth.updateUser({
      data: { display_name: displayName }
    })
    if (error) throw error

    if (data.user) {
      await window.api.auth.storeUser({
        id: data.user.id,
        email: data.user.email!,
        displayName: displayName,
      })
    }
    return data
  },

  async updateDashboardCover(coverUrl: string | null) {
    const activeUser = useUserStore.getState().user
    if (isLocalGuestUser(activeUser) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      if (activeUser) {
        const nextUser = {
          ...activeUser,
          user_metadata: {
            ...(activeUser.user_metadata || {}),
            dashboard_cover: coverUrl ?? undefined,
          },
        }
        useUserStore.getState().setUser(nextUser)
        return { user: nextUser }
      }
      return { user: activeUser }
    }
    const { data, error } = await supabase.auth.updateUser({
      data: { dashboard_cover: coverUrl }
    })
    if (error) throw error
    if (data.user) useUserStore.getState().setUser(data.user)
    return data
  },

  async updateAvatar(avatarUrl: string | null) {
    const activeUser = useUserStore.getState().user
    if (isLocalGuestUser(activeUser)) {
      const currentName =
        activeUser?.user_metadata?.display_name ||
        useUserStore.getState().localUser?.display_name ||
        'Local Writer'
      const updated = await window.api.auth.storeUser({
        id: LOCAL_GUEST_USER_ID,
        email: LOCAL_GUEST_EMAIL,
        displayName: currentName,
        avatarUrl: avatarUrl ?? '',
      })
      const nextUser = buildGuestSupabaseUser(currentName, avatarUrl)
      useUserStore.getState().setUser(nextUser)
      if (updated) useUserStore.getState().setLocalUser(updated)
      return { user: nextUser }
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (activeUser) {
        const nextUser = {
          ...activeUser,
          user_metadata: {
            ...(activeUser.user_metadata || {}),
            avatar_url: avatarUrl ?? undefined,
          },
        }
        useUserStore.getState().setUser(nextUser)
        return { user: nextUser }
      }
      return { user: activeUser }
    }

    const { data, error } = await supabase.auth.updateUser({
      data: { avatar_url: avatarUrl }
    })
    if (error) throw error
    if (data.user) useUserStore.getState().setUser(data.user)
    return data
  }
}

export type { User }
