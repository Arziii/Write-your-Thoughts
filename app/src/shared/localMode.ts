export const LOCAL_GUEST_USER_ID = 'local-guest'
export const LOCAL_GUEST_EMAIL = 'local@device'
export const LOCAL_GUEST_STORAGE_KEY = 'wyt_local_guest_session'

export function isLocalGuestId(userId?: string | null): boolean {
  return userId === LOCAL_GUEST_USER_ID
}

export function isLocalGuestUser(user?: { id?: string | null } | null): boolean {
  return isLocalGuestId(user?.id)
}
