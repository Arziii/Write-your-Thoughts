import { isLoopbackAIUrl } from '../../../../shared/localAI'
import type { AIProvider, ProviderSettings, Settings } from '../../types'

function normalizeProviderId(provider?: string | null): string {
  return String(provider || '').trim().toLowerCase()
}

export function normalizeProviderSettingsMap(raw: unknown): Record<string, ProviderSettings> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, ProviderSettings>
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, ProviderSettings>
      }
    } catch {
      return {}
    }
  }
  return {}
}

export function isLocalAIProvider(provider?: AIProvider | string, baseUrl?: string): boolean {
  const normalized = normalizeProviderId(provider)
  return normalized === 'ollama' || normalized === 'lmstudio' ||
    (normalized === 'custom' && isLoopbackAIUrl(baseUrl))
}

export function isOllamaCloudModel(model: string): boolean {
  return /(?:^|[:-])cloud(?:$|[:-])/i.test(model)
}

export function resolveAISettings(
  provider: AIProvider,
  legacyKey?: string,
  overrides?: Record<string, ProviderSettings> | string,
): ProviderSettings {
  const normalizedProvider = normalizeProviderId(provider)
  const settingsMap = normalizeProviderSettingsMap(overrides)
  const configured = settingsMap[normalizedProvider] ?? settingsMap[provider]
  return {
    ...configured,
    apiKey: configured?.apiKey?.trim() ||
      (isLocalAIProvider(normalizedProvider, configured?.baseUrl) ? undefined : legacyKey?.trim()),
  }
}

export function getAIConfigurationError(settings: Settings | null): string | undefined {
  if (!settings) return 'Open Settings to configure an AI provider.'
  const provider = normalizeProviderId(settings.ai_provider || 'openai') || 'openai'
  const settingsMap = normalizeProviderSettingsMap(settings.ai_settings)
  const configured = settingsMap[provider] ?? settingsMap[settings.ai_provider]
  if (isLocalAIProvider(provider, configured?.baseUrl)) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You’re offline. Select Ollama or LM Studio in Settings to keep using AI.'
  }
  if (!configured?.apiKey?.trim() && !settings.ai_api_key?.trim()) {
    return 'Set an AI API key in Settings first.'
  }
}
