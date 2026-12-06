import { create } from 'zustand'

export const AI_ENABLED_KEY = 'wyt_ai_features_enabled'
export const AI_WARNING_ACK_KEY = 'wyt_ai_warning_acknowledged'

export interface AIPreferences {
  aiEnabled: boolean
  warningAcknowledged: boolean
}

export function parseAIPreferences(
  rawEnabled: string | null,
  rawAck: string | null
): AIPreferences {
  return {
    aiEnabled: rawEnabled === 'true',
    warningAcknowledged: rawAck === 'true',
  }
}

export function readAIPreferences(): AIPreferences {
  if (typeof localStorage === 'undefined') {
    return { aiEnabled: false, warningAcknowledged: false }
  }
  try {
    return parseAIPreferences(
      localStorage.getItem(AI_ENABLED_KEY),
      localStorage.getItem(AI_WARNING_ACK_KEY)
    )
  } catch {
    return { aiEnabled: false, warningAcknowledged: false }
  }
}

export function writeAIPreferences(prefs: AIPreferences): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(AI_ENABLED_KEY, String(prefs.aiEnabled))
    localStorage.setItem(AI_WARNING_ACK_KEY, String(prefs.warningAcknowledged))
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

interface AIPreferencesStore extends AIPreferences {
  setAiEnabled: (enabled: boolean) => void
  acknowledgeWarningAndEnable: () => void
}

const initial = readAIPreferences()

export const useAIPreferencesStore = create<AIPreferencesStore>((set, get) => ({
  aiEnabled: initial.aiEnabled,
  warningAcknowledged: initial.warningAcknowledged,
  setAiEnabled: (enabled: boolean) => {
    const next: AIPreferences = {
      aiEnabled: enabled,
      warningAcknowledged: get().warningAcknowledged,
    }
    writeAIPreferences(next)
    set(next)
  },
  acknowledgeWarningAndEnable: () => {
    const next: AIPreferences = {
      aiEnabled: true,
      warningAcknowledged: true,
    }
    writeAIPreferences(next)
    set(next)
  },
}))
