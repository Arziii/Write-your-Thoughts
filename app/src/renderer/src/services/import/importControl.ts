export interface ImportLimits {
  maxFileBytes: number
  maxInputBytes: number
  maxEntryBytes: number
  maxExpandedBytes: number
  maxEntries: number
  maxFiles: number
  maxDocuments: number
  maxCandidates: number
  maxPdfPages: number
}

const MiB = 1024 * 1024
export const IMPORT_LIMITS: Readonly<ImportLimits> = Object.freeze({
  maxFileBytes: 64 * MiB,
  maxInputBytes: 128 * MiB,
  maxEntryBytes: 32 * MiB,
  maxExpandedBytes: 128 * MiB,
  maxEntries: 2000,
  maxFiles: 200,
  maxDocuments: 500,
  maxCandidates: 2000,
  maxPdfPages: 2000,
})

export class ImportLimitError extends Error {
  constructor(message: string) {
    super(`${message} Split the import into smaller files or batches.`)
    this.name = 'ImportLimitError'
  }
}

export function throwIfImportCanceled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Import canceled.', 'AbortError')
}

export function isImportStopError(error: unknown): boolean {
  if (error instanceof ImportLimitError) return true
  // DOMException and worker/iframe errors need not share this realm's Error prototype.
  if (!error || typeof error !== 'object') return false
  const name = (error as { name?: unknown }).name
  return name === 'AbortError' || name === 'ImportLimitError'
}

/** One budget per selection, shared by project ZIPs, nested ZIPs and DOCX members. */
export class ImportContext {
  readonly limits: Readonly<ImportLimits>
  private inputBytes = 0
  private expandedBytes = 0
  private entries = 0
  private documents = 0
  private pdfPages = 0

  constructor(readonly signal?: AbortSignal, limits: Partial<ImportLimits> = {}) {
    this.limits = { ...IMPORT_LIMITS, ...limits }
    for (const value of Object.values(this.limits)) {
      if (!Number.isSafeInteger(value) || value < 1) throw new Error('Invalid import limit.')
    }
  }

  check(): void { throwIfImportCanceled(this.signal) }

  async checkpoint(): Promise<void> {
    this.check()
    await new Promise<void>(resolve => setTimeout(resolve, 0))
    this.check()
  }

  checkFile(bytes: number): void {
    this.check()
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > this.limits.maxFileBytes) {
      throw new ImportLimitError(`A file exceeds the ${this.limits.maxFileBytes / MiB} MiB input limit.`)
    }
  }

  claimInput(bytes: number): void {
    this.check()
    if (bytes > this.limits.maxInputBytes - this.inputBytes) throw new ImportLimitError('The selected files exceed the total input limit.')
    this.inputBytes += bytes
  }

  claimExpanded(bytes: number): void {
    this.check()
    if (bytes > this.limits.maxExpandedBytes - this.expandedBytes) throw new ImportLimitError('Archives exceed the total expanded-data limit.')
    this.expandedBytes += bytes
  }

  claimEntries(count: number): void {
    this.check()
    if (count > this.limits.maxEntries - this.entries) throw new ImportLimitError('Archives contain too many entries.')
    this.entries += count
  }

  claimDocument(): void {
    this.check()
    if (++this.documents > this.limits.maxDocuments) throw new ImportLimitError('The import contains too many documents.')
  }

  claimPdfPages(count: number): void {
    this.check()
    if (count > this.limits.maxPdfPages - this.pdfPages) throw new ImportLimitError('The import contains too many PDF pages.')
    this.pdfPages += count
  }
}

export async function readBoundedStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  context: ImportContext,
  maxBytes: number,
  claimBytes: (bytes: number) => void,
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let total = 0
  const abort = () => { void reader.cancel().catch(() => {}) }
  context.signal?.addEventListener('abort', abort, { once: true })
  try {
    context.check()
    while (true) {
      const { done, value } = await reader.read()
      context.check()
      if (done) break
      if (value.byteLength > maxBytes - total) throw new ImportLimitError('An input or expanded archive entry exceeds its byte limit.')
      claimBytes(value.byteLength)
      total += value.byteLength
      chunks.push(value)
      if (chunks.length % 8 === 0) await context.checkpoint()
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    return bytes
  } catch (error) {
    await reader.cancel(error).catch(() => {})
    throw error
  } finally {
    context.signal?.removeEventListener('abort', abort)
    reader.releaseLock()
  }
}

export async function readImportFile(file: File, context: ImportContext): Promise<Uint8Array> {
  context.checkFile(file.size)
  return readBoundedStream(file.stream().getReader(), context, context.limits.maxFileBytes, bytes => context.claimInput(bytes))
}
