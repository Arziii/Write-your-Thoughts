export const KOKORO_PASSAGE_LIMIT = 650

export interface KokoroStatus {
  runtimeInstalled: boolean
  modelInstalled: boolean
}

export function isKokoroReady(status: KokoroStatus | null): boolean {
  return Boolean(status?.runtimeInstalled && status.modelInstalled)
}

export function kokoroStatusMessage(status: KokoroStatus): string {
  if (!status.runtimeInstalled) {
    return 'The optional Kokoro runtime is not included in this build. Voice files alone cannot enable neural playback or WAV export. Use System Voices for read aloud.'
  }
  if (!status.modelInstalled) {
    return 'The Kokoro runtime is installed. Download the voice pack in Settings → Optional Tools to enable neural playback and WAV export.'
  }
  return 'The Kokoro runtime and voice files are installed. Neural playback and WAV export are available on this device.'
}

export interface KokoroVoice {
  id: string
  name: string
  language: string
  speaker: number
}

// Speaker order follows Sherpa-ONNX’s Kokoro v1.0 model.
const voiceGroups = [
  { language: 'en-US', prefix: 'af', start: 0, names: ['Alloy', 'Aoede', 'Bella', 'Heart', 'Jessica', 'Kore', 'Nicole', 'Nova', 'River', 'Sarah', 'Sky'] },
  { language: 'en-US', prefix: 'am', start: 11, names: ['Adam', 'Echo', 'Eric', 'Fenrir', 'Liam', 'Michael', 'Onyx', 'Puck', 'Santa'] },
  { language: 'en-GB', prefix: 'bf', start: 20, names: ['Alice', 'Emma', 'Isabella', 'Lily'] },
  { language: 'en-GB', prefix: 'bm', start: 24, names: ['Daniel', 'Fable', 'George', 'Lewis'] },
  { language: 'zh-CN', prefix: 'zf', start: 45, names: ['Xiaobei', 'Xiaoni', 'Xiaoxiao', 'Xiaoyi'] },
  { language: 'zh-CN', prefix: 'zm', start: 49, names: ['Yunjian', 'Yunxi', 'Yunxia', 'Yunyang'] },
]

export const KOKORO_VOICES: KokoroVoice[] = voiceGroups.flatMap(({ language, prefix, start, names }) => (
  names.map((name, index) => ({ id: `${prefix}_${name.toLowerCase()}`, name, language, speaker: start + index }))
))

export interface KokoroSpeechRequest {
  id: string
  voiceId: string
  text: string
  speed?: number
  storytellingPacing?: boolean
}
