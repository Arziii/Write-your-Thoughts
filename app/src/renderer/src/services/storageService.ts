import { supabase } from './supabase'
import { useUserStore } from '../stores/userStore'
import { isLocalGuestUser } from '../../../shared/localMode'

const MAX_LOCAL_IMAGE_DIM = 1024

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}

async function encodeImageAsLocalDataUrl(
  file: File,
  maxDim: number = MAX_LOCAL_IMAGE_DIM,
  jpegQuality: number = 0.86
): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file)
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawUrl
  }

  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
        const targetW = Math.max(1, Math.round(img.width * scale))
        const targetH = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(rawUrl)
          return
        }
        ctx.drawImage(img, 0, 0, targetW, targetH)
        const preferPng = file.type === 'image/png' && file.size <= 700_000
        resolve(preferPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', jpegQuality))
      } catch {
        resolve(rawUrl)
      }
    }
    img.onerror = () => resolve(rawUrl)
    img.src = rawUrl
  })
}

export interface UploadImageOptions {
  maxLocalDim?: number
  jpegQuality?: number
}

/**
 * Uploads an image either to Supabase Storage (when signed in to an online cloud account)
 * or encodes/optimizes it locally as an offline data URL for Local-Only / offline use.
 */
export async function uploadImage(
  file: File,
  type: 'books' | 'characters' | 'locations',
  entityId: string,
  options?: UploadImageOptions
): Promise<string> {
  const maxLocalDim = options?.maxLocalDim ?? MAX_LOCAL_IMAGE_DIM
  const jpegQuality = options?.jpegQuality ?? 0.86
  const activeUser = useUserStore.getState().user
  const isGuest = isLocalGuestUser(activeUser)

  if (isGuest || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return encodeImageAsLocalDataUrl(file, maxLocalDim, jpegQuality)
  }

  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session?.user) {
    return encodeImageAsLocalDataUrl(file, maxLocalDim, jpegQuality)
  }

  const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'])
  let ext = file.name.includes('.') ? (file.name.split('.').pop()?.toLowerCase() ?? 'jpg') : 'jpg'
  if (ext === 'jfif') ext = 'jpeg'
  if (!ALLOWED_IMAGE_EXTS.has(ext)) ext = 'jpg'
  const path = `${session.user.id}/${type}/${entityId}.${ext}`

  try {
    const { error } = await supabase.storage
      .from('images')
      .upload(path, file, { upsert: true, contentType: file.type })

    if (error) {
      return encodeImageAsLocalDataUrl(file, maxLocalDim, jpegQuality)
    }

    const { data } = supabase.storage.from('images').getPublicUrl(path)
    return `${data.publicUrl}?t=${Date.now()}`
  } catch {
    return encodeImageAsLocalDataUrl(file, maxLocalDim, jpegQuality)
  }
}

/**
 * Deletes an image from the Supabase `images` bucket if signed in to an online cloud account.
 * Silently ignores errors and skips network calls in Local-Only or offline mode.
 */
export async function deleteImage(
  type: 'books' | 'characters' | 'locations',
  entityId: string,
  ext: string = 'jpg'
): Promise<void> {
  const activeUser = useUserStore.getState().user
  if (isLocalGuestUser(activeUser) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return
  }

  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session?.user) return

  const extensions = ['jpg', 'jpeg', 'png', 'webp', 'gif']
  const paths =
    ext !== 'unknown'
      ? [`${session.user.id}/${type}/${entityId}.${ext}`]
      : extensions.map((e) => `${session.user.id}/${type}/${entityId}.${e}`)

  await supabase.storage.from('images').remove(paths)
}

/**
 * Checks whether a URL is a remote Supabase Storage URL.
 */
export function isSupabaseUrl(url: string): boolean {
  return url.startsWith('https://') && url.includes('supabase')
}
