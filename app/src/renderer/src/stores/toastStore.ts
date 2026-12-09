import { create } from 'zustand'
import type { Toast, ToastAction, ToastType } from '../types'
import { v4 as uuidv4 } from 'uuid'

interface ToastStore {
  toasts: Toast[]
  addToast: (message: string, type?: ToastType, duration?: number, action?: ToastAction) => void
  removeToast: (id: string) => void
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  addToast: (message, type = 'info', duration = 3000, action) => {
    const id = uuidv4()
    set((s) => ({ toasts: [...s.toasts, { id, type, message, duration, action }] }))
    if (duration > 0) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
      }, duration)
    }
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
