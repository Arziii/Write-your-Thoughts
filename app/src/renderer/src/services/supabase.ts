import { createClient } from '@supabase/supabase-js'

function cleanEnvValue(raw: string | undefined, keyName: string): string {
  let val = String(raw || '').trim()
  if (val.startsWith(`${keyName}=`)) {
    val = val.slice(keyName.length + 1).trim()
  }
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim()
  }
  return val
}

// These will be configured through settings/env
const supabaseUrl = cleanEnvValue(import.meta.env.VITE_SUPABASE_URL, 'VITE_SUPABASE_URL')
const supabaseAnonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY, 'VITE_SUPABASE_ANON_KEY')

// Fallback to a valid URL format so the app doesn't crash on boot if .env is missing
const hasValidUrl = /^https?:\/\/[^/\s]+/i.test(supabaseUrl)
export const isSupabaseConfigured = hasValidUrl && Boolean(supabaseAnonKey)
const safeUrl = hasValidUrl ? supabaseUrl : 'https://setup-pending.supabase.co'
const safeKey = supabaseAnonKey || 'setup-pending-key'
export const authStorageKey = 'sb-' + new URL(safeUrl).hostname.split('.')[0] + '-auth-token'

export const supabase = createClient(safeUrl, safeKey, {
  global: {
    fetch: (input, init) => {
      if (!isSupabaseConfigured) {
        return Promise.reject(new TypeError('Cloud sync is not configured'))
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return Promise.reject(new TypeError('Cloud connection is offline'))
      }
      return fetch(input, init)
    },
  },
  auth: {
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
    storageKey: authStorageKey,
    persistSession: isSupabaseConfigured,
    autoRefreshToken: isSupabaseConfigured,
    detectSessionInUrl: false, // Desktop app - no URL-based auth
  },
})

export type { User } from '@supabase/supabase-js'
