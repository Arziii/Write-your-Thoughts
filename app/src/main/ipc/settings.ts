import { IpcMain, safeStorage } from 'electron'
import { dbGet, dbTransaction } from '../database/init'
import { v4 as uuidv4 } from 'uuid'

const ENCRYPTED_PREFIX = 'enc:v1:'
const SECRET_KEY_PATTERN = /api_?key|secret|token|password/i

function encryptSecretString(plain: string): string {
  if (!plain) return ''
  if (plain.startsWith(ENCRYPTED_PREFIX)) return plain
  try {
    if (safeStorage?.isEncryptionAvailable?.()) {
      return `${ENCRYPTED_PREFIX}${safeStorage.encryptString(plain).toString('base64')}`
    }
  } catch (err) {
    console.warn('[Settings] safeStorage encryption unavailable; storing setting without OS encryption:', err)
  }
  return plain
}

function decryptSecretString(stored: unknown): string {
  if (typeof stored !== 'string' || !stored) return ''
  if (!stored.startsWith(ENCRYPTED_PREFIX)) return stored
  try {
    if (!safeStorage?.isEncryptionAvailable?.()) {
      console.warn('[Settings] safeStorage decryption unavailable on this system.')
      return ''
    }
    const payload = Buffer.from(stored.slice(ENCRYPTED_PREFIX.length), 'base64')
    return safeStorage.decryptString(payload)
  } catch {
    console.warn('[Settings] Failed to decrypt stored secret; returning empty value for safe recovery.')
    return ''
  }
}

function transformNestedSecrets(node: unknown, mode: 'encrypt' | 'decrypt'): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => transformNestedSecrets(item, mode))
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (SECRET_KEY_PATTERN.test(key) && typeof value === 'string') {
        out[key] = mode === 'encrypt' ? encryptSecretString(value) : decryptSecretString(value)
      } else {
        out[key] = transformNestedSecrets(value, mode)
      }
    }
    return out
  }
  return node
}

function hydrateSettingsRow(row: Record<string, any> | undefined) {
  if (!row) return row
  if (typeof row.ai_api_key === 'string') {
    row.ai_api_key = decryptSecretString(row.ai_api_key)
  }
  if (typeof row.ai_settings === 'string') {
    try {
      const parsed = JSON.parse(row.ai_settings)
      row.ai_settings = transformNestedSecrets(parsed, 'decrypt')
    } catch {
      row.ai_settings = {}
    }
  }
  return row
}

function serializeEncryptedAiSettings(raw: string | Record<string, unknown>): string {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    const encrypted = transformNestedSecrets(parsed, 'encrypt')
    return JSON.stringify(encrypted)
  } catch {
    return '{}'
  }
}

export function registerSettingsHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('settings:get', async (_event, userId: string) => {
    const row = dbGet('SELECT * FROM settings WHERE user_id = ?', [userId])
    return hydrateSettingsRow(row)
  })

  ipcMain.handle(
    'settings:update',
    async (
      _event,
      data: {
        userId: string
        theme?: string
        accentColor?: string
        editorFont?: string
        fontSize?: number
        lineSpacing?: number
        aiProvider?: string
        aiApiKey?: string
        aiSettings?: string
        aiStylePrompt?: string
        preserveFormatting?: boolean
        autosaveInterval?: number
      }
    ) => {
      const existing = dbGet('SELECT id FROM settings WHERE user_id = ?', [data.userId])

      const updates: string[] = []
      const params: unknown[] = []

      if (data.theme !== undefined) {
        updates.push('theme = ?')
        params.push(data.theme)
      }
      if (data.accentColor !== undefined) {
        updates.push('accent_color = ?')
        params.push(data.accentColor)
      }
      if (data.editorFont !== undefined) {
        updates.push('editor_font = ?')
        params.push(data.editorFont)
      }
      if (data.fontSize !== undefined) {
        updates.push('font_size = ?')
        params.push(data.fontSize)
      }
      if (data.lineSpacing !== undefined) {
        updates.push('line_spacing = ?')
        params.push(data.lineSpacing)
      }
      if (data.aiProvider !== undefined) {
        updates.push('ai_provider = ?')
        params.push(data.aiProvider)
      }
      if (data.aiApiKey !== undefined) {
        updates.push('ai_api_key = ?')
        params.push(encryptSecretString(data.aiApiKey))
      }
      if (data.aiSettings !== undefined) {
        updates.push('ai_settings = ?')
        params.push(serializeEncryptedAiSettings(data.aiSettings))
      }
      if (data.aiStylePrompt !== undefined) {
        updates.push('ai_style_prompt = ?')
        params.push(data.aiStylePrompt)
      }
      if (data.preserveFormatting !== undefined) {
        updates.push('preserve_formatting = ?')
        params.push(data.preserveFormatting ? 1 : 0)
      }
      if (data.autosaveInterval !== undefined) {
        updates.push('autosave_interval = ?')
        params.push(data.autosaveInterval)
      }

      if (!existing || updates.length > 0) {
        dbTransaction((database) => {
          if (!existing) {
            database.run("INSERT INTO settings (id, user_id, created_at) VALUES (?, ?, datetime('now'))", [
              uuidv4(),
              data.userId,
            ])
          }
          if (updates.length > 0) {
            params.push(data.userId)
            database.run(`UPDATE settings SET ${updates.join(', ')} WHERE user_id = ?`, params as any)
          }
        })
      }

      const row = dbGet('SELECT * FROM settings WHERE user_id = ?', [data.userId])
      return hydrateSettingsRow(row)
    }
  )
}
