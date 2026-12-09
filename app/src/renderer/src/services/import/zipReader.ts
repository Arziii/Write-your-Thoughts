import { ImportContext, ImportLimitError, isImportStopError, readBoundedStream } from './importControl'

export interface ZipEntry {
  path: string
  name: string
  bytes: Uint8Array
  isDirectory: boolean
  warning?: string
}

const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_DIR_SIGNATURE = 0x02014b50
const LOCAL_FILE_SIGNATURE = 0x04034b50
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let crc = n
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc >>> 0
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)
}

async function decompressWithStream(bytes: Uint8Array, format: 'deflate-raw' | 'deflate', context: ImportContext, maxBytes: number): Promise<Uint8Array> {
  context.check()
  if (typeof DecompressionStream === 'undefined') throw new Error('Built-in DecompressionStream is not available in this runtime.')
  const stream = new DecompressionStream(format)
  const writer = stream.writable.getWriter()
  // Observe rejection immediately: a read limit/cancel may reject the write before it is awaited.
  const written = writer.write(new Uint8Array(bytes)).then(() => writer.close()).then(() => null, error => ({ error }))
  try {
    const output = await readBoundedStream(stream.readable.getReader(), context, maxBytes, count => context.claimExpanded(count))
    const failure = await written
    if (failure) throw failure.error
    context.check()
    return output
  } catch (error) {
    await writer.abort(error).catch(() => {})
    await written
    throw error
  } finally {
    writer.releaseLock()
  }
}

export async function inflateRaw(bytes: Uint8Array, context = new ImportContext(), maxBytes = context.limits.maxEntryBytes): Promise<Uint8Array> {
  return decompressWithStream(bytes, 'deflate-raw', context, maxBytes)
}

export async function inflateZlib(bytes: Uint8Array, context = new ImportContext()): Promise<Uint8Array> {
  try {
    return await decompressWithStream(bytes, 'deflate', context, context.limits.maxEntryBytes)
  } catch (error) {
    if (isImportStopError(error)) throw error
    return inflateRaw(bytes, context)
  }
}

function isMacJunkPath(path: string): boolean {
  const lower = path.toLowerCase()
  const name = path.split('/').pop() || path
  return lower.startsWith('__macosx/') || lower.includes('/__macosx/') || name === '.DS_Store' || name.startsWith('._')
}

export async function readZipEntries(bytes: Uint8Array, context = new ImportContext()): Promise<ZipEntry[]> {
  context.checkFile(bytes.length)
  if (bytes.length < 22) throw new Error('Archive is too small to be a valid ZIP file.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let pos = bytes.length - 22, min = Math.max(0, bytes.length - 65557); pos >= min; pos--) {
    if (view.getUint32(pos, true) === EOCD_SIGNATURE && pos + 22 + view.getUint16(pos + 20, true) === bytes.length) { eocd = pos; break }
  }
  if (eocd < 0) throw new Error('ZIP End of Central Directory signature not found or truncated.')
  const count = view.getUint16(eocd + 10, true)
  const cdSize = view.getUint32(eocd + 12, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  if (view.getUint16(eocd + 4, true) || view.getUint16(eocd + 6, true) || view.getUint16(eocd + 8, true) !== count) throw new Error('Multi-disk ZIP archives are not supported.')
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw new Error('ZIP64 archives are not supported.')
  if (cdOffset + cdSize > eocd) throw new Error('ZIP Central Directory is out of bounds.')
  context.claimEntries(count)
  const decoder = new TextDecoder('utf-8')
  const entries: ZipEntry[] = []
  let cursor = cdOffset
  const cdEnd = cdOffset + cdSize

  for (let i = 0; i < count; i++) {
    await context.checkpoint()
    if (cursor + 46 > cdEnd || view.getUint32(cursor, true) !== CENTRAL_DIR_SIGNATURE) throw new Error('Corrupted or truncated ZIP Central Directory.')
    const flags = view.getUint16(cursor + 8, true)
    const method = view.getUint16(cursor + 10, true)
    const expectedCrc = view.getUint32(cursor + 16, true)
    const compressedSize = view.getUint32(cursor + 20, true)
    const expandedSize = view.getUint32(cursor + 24, true)
    const nameLen = view.getUint16(cursor + 28, true)
    const extraLen = view.getUint16(cursor + 30, true)
    const commentLen = view.getUint16(cursor + 32, true)
    const localOffset = view.getUint32(cursor + 42, true)
    if ([compressedSize, expandedSize, localOffset].includes(0xffffffff)) throw new Error('ZIP64 entries are not supported.')
    if (cursor + 46 + nameLen + extraLen + commentLen > cdEnd) throw new Error('Truncated ZIP entry name or metadata.')
    const path = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen)).replace(/\\/g, '/')
    cursor += 46 + nameLen + extraLen + commentLen
    if (expandedSize > context.limits.maxEntryBytes) throw new ImportLimitError('ZIP entry "' + path + '" exceeds the expanded-entry limit.')
    if (!path || path.endsWith('/') || isMacJunkPath(path)) continue
    const name = path.split('/').pop() || path
    if ((flags & 1) || (method !== 0 && method !== 8)) {
      entries.push({ path, name, bytes: new Uint8Array(), isDirectory: false, warning: flags & 1 ? 'Encrypted ZIP entry skipped.' : 'Unsupported ZIP compression method (' + method + ').' })
      continue
    }
    if (localOffset + 30 > cdOffset || view.getUint32(localOffset, true) !== LOCAL_FILE_SIGNATURE) throw new Error('Invalid ZIP local header for "' + path + '".')
    if (view.getUint16(localOffset + 8, true) !== method || view.getUint16(localOffset + 6, true) !== flags) throw new Error('Mismatched ZIP headers for "' + path + '".')
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true)
    const dataEnd = dataStart + compressedSize
    if (dataStart > cdOffset || dataEnd > cdOffset) throw new Error('Truncated ZIP data for "' + path + '".')
    const compressed = bytes.subarray(dataStart, dataEnd)
    let output: Uint8Array
    if (method === 0) {
      if (compressedSize !== expandedSize) throw new Error('ZIP entry size mismatch for "' + path + '".')
      context.claimExpanded(expandedSize)
      output = compressed.slice()
    } else {
      output = await inflateRaw(compressed, context)
    }
    if (output.length !== expandedSize || crc32(output) !== expectedCrc) throw new Error('ZIP entry size or checksum mismatch for "' + path + '".')
    entries.push({ path, name, bytes: output, isDirectory: false })
  }
  if (cursor !== cdEnd) throw new Error('ZIP Central Directory size does not match its entries.')
  return entries
}
