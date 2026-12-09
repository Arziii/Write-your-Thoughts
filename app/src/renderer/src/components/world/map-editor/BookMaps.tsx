import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { Check, ChevronDown, ExternalLink, ImagePlus, Map as MapIcon, MapPin as PinIcon, MoreHorizontal, Pencil, Plus, Trash2, X } from 'lucide-react'
import { MAP_IMAGE_LIMIT } from '../../../../../shared/maps'
import type { BookMap, MapImage, MapPin } from '../../../../../shared/maps'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useThemeStore } from '../../../stores/themeStore'
import Modal from '../../ui/Modal'
import { Button } from '../../ui/primitives'
import MapCanvas from './MapCanvas'
import ParchmentMapTools, { disposeParchmentMap, initializeParchmentMap, loadParchmentFeatures } from './ParchmentMapTools'
import type { MapFeature } from './ParchmentMapTools'
import LocationSummaryPanel from '../LocationSummaryPanel'
import { MAP_STARTER_PRESETS, type MapStarterPreset, type MapStarterPresetId } from './mapStarterPresets'

const fieldStyle = 'min-w-0 rounded-[var(--theme-radius-sm)] border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-1.5 text-sm text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none'
const getError = (error: unknown) => error instanceof Error ? error.message : 'Could not save the map. Try again.'

type MapAction = { type: 'create' } | { type: 'rename' | 'delete'; map: BookMap }

export default function BookMaps({ bookId }: { bookId: string }) {
  const [maps, setMaps] = useState<BookMap[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [action, setAction] = useState<MapAction | null>(null)
  const [name, setName] = useState('')
  const [starterPreset, setStarterPreset] = useState<MapStarterPresetId>('open-ocean')
  const storageKey = `wyt-map-selection-${bookId}`
  const selectedMap = maps.find(map => map.id === selectedId)
  const focused = useWorkspaceStore(state => state.mapEditorFocused)
  const setFocused = useWorkspaceStore(state => state.setMapEditorFocused)
  const mapTheme = useThemeStore(state => state.mapTheme)

  useEffect(() => () => setFocused(false), [setFocused])

  useEffect(() => {
    if (window.api.isMock) {
      setLoadError('Open the desktop app to use your book’s maps.')
      setLoading(false)
      return
    }
    let cancelled = false
    window.api.maps.list(bookId).then((items: BookMap[]) => {
      if (cancelled) return
      const last = localStorage.getItem(storageKey)
      setMaps(items)
      setSelectedId(items.find(map => map.id === last)?.id ?? items[0]?.id ?? '')
    }).catch((error: unknown) => {
      if (!cancelled) setLoadError(getError(error))
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [bookId, storageKey])

  function selectMap(id: string) {
    localStorage.setItem(storageKey, id)
    setSelectedId(id)
  }

  function startAction(next: MapAction) {
    setActionError('')
    setName(next.type === 'create' ? '' : next.map.name)
    setStarterPreset('open-ocean')
    setAction(next)
  }

  const trimmedMapName = name.trim()
  const isDuplicateMapName = Boolean(
    action &&
    action.type !== 'delete' &&
    trimmedMapName &&
    maps.some(item =>
      (action.type === 'create' || item.id !== action.map.id) &&
      item.name.trim().toLowerCase() === trimmedMapName.toLowerCase()
    )
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || busy || isDuplicateMapName) return
    setBusy(true)
    setActionError('')
    try {
      if (action.type === 'create') {
        const map: BookMap = await window.api.maps.create({ bookId, name: trimmedMapName })
        await initializeParchmentMap(map.id, starterPreset)
        setMaps(current => [...current, map])
        selectMap(map.id)
      } else if (action.type === 'rename') {
        const map: BookMap = await window.api.maps.rename({ mapId: action.map.id, name: trimmedMapName })
        setMaps(current => current.map(item => item.id === map.id ? map : item))
      } else {
        await window.api.maps.delete(action.map.id)
        const remaining = maps.filter(map => map.id !== action.map.id)
        setMaps(remaining)
        selectMap(remaining[0]?.id ?? '')
        disposeParchmentMap(action.map.id)
      }
      setAction(null)
    } catch (error) {
      setActionError(getError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      data-map-chrome={mapTheme.chromeTheme}
      className="map-studio-shell bg-[hsl(var(--studio-desk))] flex h-full min-h-0 flex-col text-surface-100"
    >
      {selectedMap ? (
        <MapWorkspace
          key={selectedMap.id}
          map={selectedMap}
          maps={maps}
          onSelectMap={selectMap}
          onCreateMap={() => startAction({ type: 'create' })}
          onRenameMap={() => startAction({ type: 'rename', map: selectedMap })}
          onDeleteMap={() => startAction({ type: 'delete', map: selectedMap })}
          bookId={bookId}
          focused={focused}
          onFocusChange={setFocused}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 shadow-sm">
            <MapIcon className="h-6 w-6" aria-hidden="true" />
          </div>
          <p role="status" className="max-w-sm text-sm text-surface-300">
            {loadError || (loading ? 'Loading maps…' : 'Create a map to sculpt your world and place Story Bible locations.')}
          </p>
          {!loading && !loadError && (
            <Button variant="primary" size="md" onClick={() => startAction({ type: 'create' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Map</span>
            </Button>
          )}
        </div>
      )}

      {action && (
        <Modal isOpen onClose={() => { if (!busy) setAction(null) }} title={action.type === 'delete' ? 'Delete Map' : action.type === 'rename' ? 'Rename Map' : 'New Map'} size={action.type === 'create' ? 'md' : 'sm'}>
          <form className="flex flex-col gap-4" onSubmit={submit}>
            {action.type === 'delete' ? (
              <p className="text-sm text-surface-300">
                Permanently delete map &ldquo;{action.map.name}&rdquo; along with its painted terrain, stamps, and pins? Linked Story Bible locations will remain in your book, but this map cannot be recovered.
              </p>
            ) : (
              <div className="space-y-1.5">
                <label className="flex flex-col gap-1.5 text-sm">
                  Map name
                  <input className={fieldStyle} value={name} onChange={event => setName(event.target.value)} placeholder="World map" required maxLength={100} autoFocus aria-invalid={isDuplicateMapName || undefined} />
                </label>
                {isDuplicateMapName && (
                  <p role="alert" className="text-xs text-danger-500">
                    A map named &ldquo;{trimmedMapName}&rdquo; already exists.
                  </p>
                )}
              </div>
            )}
            {action.type === 'create' && (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-surface-400">Starter preset</span>
                  <span className="text-[11px] text-surface-500">Editable anytime in Map Studio</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Starter map preset">
                  {MAP_STARTER_PRESETS.map((preset) => {
                    const selected = starterPreset === preset.id
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setStarterPreset(preset.id)}
                        className={selected
                          ? "group flex flex-col overflow-hidden rounded-lg border-2 border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.35)] text-left shadow-sm transition-all"
                          : "group flex flex-col overflow-hidden rounded-lg border border-surface-700 bg-surface-950/60 text-left transition-all hover:border-surface-500"}
                      >
                        <StarterPresetPreview preset={preset} />
                        <div className="p-2">
                          <span className="block truncate text-xs font-semibold text-surface-100">{preset.label}</span>
                          <span className="mt-0.5 line-clamp-2 block text-[10px] leading-snug text-surface-400">{preset.description}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            {actionError && <p role="alert" className="text-sm text-danger-500">{actionError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setAction(null)}>Cancel</Button>
              <Button
                type="submit"
                variant={action.type === 'delete' ? 'danger' : 'primary'}
                size="sm"
                disabled={busy || (action.type !== 'delete' && (!trimmedMapName || isDuplicateMapName))}
              >
                {action.type === 'delete' ? 'Delete Map Forever' : action.type === 'rename' ? 'Save Name' : 'Create Map'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}


function StarterPresetPreview({ preset }: { preset: MapStarterPreset }) {
  const features = preset.build()
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 88"
      className="h-16 w-full shrink-0 border-b border-surface-800/70 bg-[#14293d]"
    >
      <rect width="160" height="88" fill="#14293d" />
      {features.filter((f) => f.tool === 'Land').map((f) => (
        <polygon
          key={f.id}
          points={f.points.map((pt) => `${(pt.x * 160).toFixed(1)},${(pt.y * 88).toFixed(1)}`).join(' ')}
          fill="#d2be96"
          stroke="#9e875c"
          strokeWidth="1.1"
        />
      ))}
      {features.filter((f) => f.tool === 'River').map((f) => (
        <polyline
          key={f.id}
          points={f.points.map((pt) => `${(pt.x * 160).toFixed(1)},${(pt.y * 88).toFixed(1)}`).join(' ')}
          fill="none"
          stroke="#2d6488"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {features.filter((f) => f.tool === 'Route').map((f) => (
        <polyline
          key={f.id}
          points={f.points.map((pt) => `${(pt.x * 160).toFixed(1)},${(pt.y * 88).toFixed(1)}`).join(' ')}
          fill="none"
          stroke="#7c5634"
          strokeWidth="1"
          strokeDasharray="2.5 2"
        />
      ))}
      {features.filter((f) => f.tool === 'Town').map((f) => (
        <circle
          key={f.id}
          cx={f.points[0].x * 160}
          cy={f.points[0].y * 88}
          r="2.2"
          fill="#6b2e26"
          stroke="#f6ebd4"
          strokeWidth="0.8"
        />
      ))}
    </svg>
  )
}
interface ToolbarSelectOption {
  value: string
  label: string
  badge?: string
}

function ToolbarSelectDropdown({
  id,
  ariaLabel,
  headerLabel,
  icon,
  label,
  placeholder,
  value,
  options,
  disabled,
  open,
  onOpenChange,
  onChange,
}: {
  id?: string
  ariaLabel: string
  headerLabel?: string
  icon: ReactNode
  label?: string
  placeholder?: string
  value: string
  options: ToolbarSelectOption[]
  disabled?: boolean
  open: boolean
  onOpenChange: (nextOpen: boolean) => void
  onChange: (value: string) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onOpenChange(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onOpenChange(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    const activeIndex = Math.max(
      0,
      options.findIndex((item) => item.value === value)
    )
    requestAnimationFrame(() => {
      optionRefs.current[activeIndex]?.focus()
    })
  }, [open, options, value])

  const selectedOption = options.find((item) => item.value === value)
  const displayLabel = label ?? selectedOption?.label ?? placeholder ?? ''
  const isPlaceholder = !value && Boolean(placeholder)

  const handleOptionKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (options.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      optionRefs.current[(index + 1) % options.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      optionRefs.current[(index - 1 + options.length) % options.length]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      optionRefs.current[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      optionRefs.current[options.length - 1]?.focus()
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            onOpenChange(true)
          }
        }}
        className="inline-flex h-8 min-w-[7.5rem] max-w-[14rem] items-center justify-between gap-2 rounded-[var(--theme-radius-sm)] border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 text-xs font-medium text-surface-100 transition-colors hover:bg-surface-850 focus:border-[hsl(var(--brand-green))] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {icon}
          <span className={`truncate ${isPlaceholder ? 'text-surface-400 font-normal' : ''}`}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-surface-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 top-full z-40 mt-1.5 min-w-[13rem] max-w-[18rem] max-h-64 overflow-y-auto rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1 shadow-xl"
        >
          {headerLabel && (
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-surface-400">
              {headerLabel}
            </div>
          )}
          {options.map((option, index) => {
            const selected = option.value === value
            return (
              <button
                key={option.value || '__empty__'}
                ref={(el) => {
                  optionRefs.current[index] = el
                }}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(option.value)
                  onOpenChange(false)
                }}
                onKeyDown={(event) => handleOptionKeyDown(event, index)}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors focus:outline-none focus:ring-1 focus:ring-[hsl(var(--brand-green))] ${
                  selected
                    ? 'bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                    : 'font-medium text-surface-100 hover:bg-surface-850'
                }`}
              >
                <span className="truncate">{option.label}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {option.badge && (
                    <span className="rounded bg-surface-850/90 px-1.5 py-0.5 text-[10px] font-medium text-surface-300">
                      {option.badge}
                    </span>
                  )}
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function MapWorkspace({
  map,
  maps,
  onSelectMap,
  onCreateMap,
  onRenameMap,
  onDeleteMap,
  bookId,
  focused,
  onFocusChange,
}: {
  map: BookMap
  maps: BookMap[]
  onSelectMap: (id: string) => void
  onCreateMap: () => void
  onRenameMap: () => void
  onDeleteMap: () => void
  bookId: string
  focused: boolean
  onFocusChange: (focused: boolean) => void
}) {
  const mapId = map.id
  const locations = useWorkspaceStore(state => state.locations)
  const openTab = useWorkspaceStore(state => state.openTab)
  const [pins, setPins] = useState<MapPin[]>([])
  const [image, setImage] = useState<Blob | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [initialFeatures, setInitialFeatures] = useState<MapFeature[] | null>(null)
  const [locationId, setLocationId] = useState('')
  const [summaryLocationId, setSummaryLocationId] = useState('')
  const [placing, setPlacing] = useState(false)
  const [openMenu, setOpenMenu] = useState<null | 'map' | 'options' | 'location'>(null)
  const menuOpen = openMenu === 'options'
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const bookLocations = locations.filter(location => location.book_id === bookId)
  const location = bookLocations.find(item => item.id === locationId)
  const summaryLocation = bookLocations.find(item => item.id === summaryLocationId)
  const existingPin = pins.some(pin => pin.locationId === locationId)
  const namedPins = pins.flatMap(pin => {
    const match = bookLocations.find(item => item.id === pin.locationId)
    return match ? [{ ...pin, name: match.name }] : []
  })

  useEffect(() => {
    if (!menuOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenMenu(null)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      window.api.maps.load(mapId),
      loadParchmentFeatures(mapId),
    ]).then(([data, loadedFeatures]) => {
      if (cancelled) return
      setPins(data.pins)
      if (data.image) setImage(new Blob([new Uint8Array(data.image.bytes)], { type: data.image.mime }))
      setInitialFeatures(loadedFeatures)
    }).catch((failure: unknown) => {
      if (!cancelled) setError(getError(failure))
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [mapId])

  useEffect(() => {
    if (!image) return
    const url = URL.createObjectURL(image)
    setImageUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  async function updateMap(operation: () => Promise<void>) {
    if (busy || loading) return
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (failure) {
      setError(getError(failure))
    } finally {
      setBusy(false)
    }
  }

  async function importImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await updateMap(async () => {
      if (file.size > MAP_IMAGE_LIMIT) throw new Error('Choose an image up to 40 MB.')
      const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This image could not be decoded.') })
      bitmap.close()
      await window.api.maps.setImage({ mapId, bytes: new Uint8Array(await file.arrayBuffer()) })
      setImage(file)
      setPlacing(false)
    })
  }

  function placePin(point: { x: number; y: number }) {
    if (!location) return
    void updateMap(async () => {
      const pin: MapPin = await window.api.maps.savePin({ mapId, locationId: location.id, ...point })
      setPins(current => [...current.filter(item => item.locationId !== pin.locationId), pin])
      setPlacing(false)
    })
  }

  function removePin() {
    void updateMap(async () => {
      await window.api.maps.removePin({ mapId, locationId })
      setPins(current => current.filter(pin => pin.locationId !== locationId))
      setSummaryLocationId(current => current === locationId ? '' : current)
      setPlacing(false)
    })
  }

  const mapControls = (
    <div className="flex flex-wrap items-center gap-2">
      <ToolbarSelectDropdown
        id="book-map-picker"
        ariaLabel="Active map"
        headerLabel={maps.length === 1 ? '1 Map' : `${maps.length} Maps`}
        icon={<MapIcon className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--brand-green))]" aria-hidden="true" />}
        label={map.name}
        value={mapId}
        disabled={busy || loading}
        open={openMenu === 'map'}
        onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'map' : null)}
        onChange={onSelectMap}
        options={maps.map((item) => ({ value: item.id, label: item.name }))}
      />

      <Button variant="secondary" size="sm" className="h-8" disabled={busy || loading} onClick={() => { setOpenMenu(null); onCreateMap() }}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>New Map</span>
      </Button>

      <div ref={menuRef} className="relative">
        <Button
          variant="secondary"
          size="sm"
          className="h-8 w-8 px-0"
          title="Map options"
          aria-label="Map options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          disabled={busy || loading}
          onClick={() => setOpenMenu((current) => (current === 'options' ? null : 'options'))}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </Button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute left-0 top-full z-40 mt-1.5 w-56 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null)
                onRenameMap()
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-surface-100 transition-colors hover:bg-surface-850"
            >
              <Pencil className="h-3.5 w-3.5 text-surface-400" aria-hidden="true" />
              <span>Rename Map</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null)
                fileInput.current?.click()
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-surface-100 transition-colors hover:bg-surface-850"
            >
              <ImagePlus className="h-3.5 w-3.5 text-surface-400" aria-hidden="true" />
              <span>{image ? 'Replace Background Image' : 'Import Background Image'}</span>
            </button>
            <div className="my-1 h-px bg-[hsl(var(--studio-edge))]" role="separator" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null)
                onDeleteMap()
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-danger-500 transition-colors hover:bg-danger-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete Map</span>
            </button>
          </div>
        )}
      </div>

      <div className="hidden h-4 w-px bg-[hsl(var(--studio-edge))] sm:block" aria-hidden="true" />

      {bookLocations.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <ToolbarSelectDropdown
            ariaLabel="Location to pin"
            headerLabel="Story Bible Locations"
            icon={<PinIcon className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />}
            label={location ? (existingPin ? `${location.name} (Pinned)` : location.name) : undefined}
            placeholder="Pin a location…"
            value={locationId}
            disabled={busy || loading}
            open={openMenu === 'location'}
            onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'location' : null)}
            onChange={(nextValue) => {
              setLocationId(nextValue)
              setPlacing(false)
            }}
            options={[
              { value: '', label: 'Pin a location…' },
              ...bookLocations.map((item) => ({
                value: item.id,
                label: item.name,
                badge: pins.some((pin) => pin.locationId === item.id) ? 'Pinned' : undefined,
              })),
            ]}
          />

          {location && (
            <>
              <Button
                variant={placing ? 'primary' : 'secondary'}
                size="sm"
                className="h-8"
                aria-pressed={placing}
                disabled={busy || loading}
                onClick={() => setPlacing(value => !value)}
              >
                <PinIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{placing ? 'Cancel Pin' : existingPin ? 'Move Pin' : 'Place Pin'}</span>
              </Button>
              {existingPin && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-8"
                    title={`Open ${location.name}`}
                    onClick={() => openTab(location.id, 'location', location.name)}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-danger-500 hover:bg-danger-500/10 hover:text-danger-500"
                    title="Remove pin from map"
                    disabled={busy}
                    onClick={removePin}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unpin</span>
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <span
          title="Create locations in Story Bible → Locations to pin them on your map"
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--theme-radius-sm)] border border-dashed border-[hsl(var(--studio-edge))] px-2.5 text-xs text-surface-400"
        >
          <PinIcon className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          <span>No locations to pin</span>
        </span>
      )}
    </div>
  )

  return (
    <>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" hidden onChange={importImage} />
      {error && (
        <p role="alert" className="border-b border-danger-500/20 bg-danger-500/10 px-4 py-1.5 text-xs font-medium text-danger-500">
          {error}
        </p>
      )}
      {loading ? (
        <>
          <div className="studio-chapter-toolbar flex min-h-[44px] shrink-0 items-center gap-2 px-3 py-1.5">
            {mapControls}
          </div>
          <div className="flex flex-1 items-center justify-center">
            <p role="status" className="text-sm text-surface-400">Loading map…</p>
          </div>
        </>
      ) : (
        <ParchmentMapTools mapId={mapId} mapName={map.name} hasImage={Boolean(imageUrl)} initialFeatures={initialFeatures} focused={focused} viewerControls={mapControls}
          onEdit={() => { setSummaryLocationId(''); setOpenMenu(null); onFocusChange(true) }}
          onExit={() => onFocusChange(false)}
          beforeDrawing={() => { setPlacing(false); setSummaryLocationId('') }}>
          {({ overlay, placementPreview, viewportOverlay, brush, onEditPoint, onCanvasClick, onCanvasContextMenu, hideImage, hidePins }) => (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {placing && location && (
                <div
                  role="status"
                  className="flex shrink-0 items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--brand-green-bg)/0.55)] px-3 py-1.5 text-xs text-surface-100"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <PinIcon className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" aria-hidden="true" />
                    Click anywhere on the map to place the pin for <strong>{location.name}</strong>.
                  </span>
                  <Button variant="ghost" size="xs" onClick={() => setPlacing(false)}>
                    Cancel
                  </Button>
                </div>
              )}
              <div data-map-artwork-isolated="true" className="flex min-h-0 min-w-0 flex-1">
                <MapCanvas overlay={overlay} placementPreview={placementPreview} viewportOverlay={viewportOverlay} brush={brush} key={imageUrl ?? 'blank'} imageUrl={imageUrl} hideImage={focused && hideImage}
                  fitTrigger={focused}
                  pins={focused && hidePins ? [] : namedPins} placing={Boolean(onEditPoint) || placing}
                  selectedLocationId={locationId} onSelectPin={id => {
                    setLocationId(id)
                    setSummaryLocationId(id)
                  }} onPlace={onEditPoint ?? placePin} onCanvasClick={placing ? undefined : onCanvasClick}
                  onCanvasContextMenu={placing ? undefined : onCanvasContextMenu} />
                {summaryLocation && <LocationSummaryPanel key={summaryLocation.id} location={summaryLocation} onClose={() => setSummaryLocationId('')} />}
              </div>
            </div>
          )}
        </ParchmentMapTools>
      )}
    </>
  )
}

