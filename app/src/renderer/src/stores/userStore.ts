import { create } from 'zustand'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import type { Settings } from '../types'
import { isLocalGuestUser } from '../../../shared/localMode'

interface UserStore {
  user: SupabaseUser | null
  isGuest: boolean
  guestBookCount: number
  localUser: import('../types').User | null
  settings: Settings | null
  isLoading: boolean
  isFreshLogin: boolean
  setUser: (user: SupabaseUser | null) => void
  setGuestBookCount: (count: number) => void
  setLocalUser: (localUser: import('../types').User | null) => void
  setSettings: (settings: Settings | null) => void
  setLoading: (loading: boolean) => void
  setIsFreshLogin: (isFresh: boolean) => void
}

export const useUserStore = create<UserStore>((set) => ({
  user: null,
  isGuest: false,
  guestBookCount: 0,
  localUser: null,
  settings: null,
  isLoading: true,
  isFreshLogin: false,
  setUser: (user) => set({ user, isGuest: isLocalGuestUser(user) }),
  setGuestBookCount: (guestBookCount) => set({ guestBookCount }),
  setLocalUser: (localUser) => set({ localUser }),
  setSettings: (settings) => set({ settings }),
  setLoading: (isLoading) => set({ isLoading }),
  setIsFreshLogin: (isFreshLogin) => set({ isFreshLogin }),
}))
