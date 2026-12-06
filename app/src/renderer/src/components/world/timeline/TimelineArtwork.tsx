import { useId } from 'react'
import type { VerseRibbonColor, VerseVignetteId } from '../../../../../shared/verseTimeline'

export interface VerseRibbonStyle {
  id: VerseRibbonColor
  label: string
  top: string
  bottom: string
  fold: string
  star: string
}

export const VERSE_RIBBON_STYLES: Record<VerseRibbonColor, VerseRibbonStyle> = {
  olive: {
    id: 'olive',
    label: 'Sage Olive',
    top: '#7a8852',
    bottom: '#566435',
    fold: '#404c26',
    star: '#f6f3e8',
  },
  gold: {
    id: 'gold',
    label: 'Antique Gold',
    top: '#c7a45c',
    bottom: '#9c7834',
    fold: '#7b5c22',
    star: '#fffaf0',
  },
  crimson: {
    id: 'crimson',
    label: 'Wax Crimson',
    top: '#a94851',
    bottom: '#7d2d36',
    fold: '#5b1e25',
    star: '#fdf5ee',
  },
  teal: {
    id: 'teal',
    label: 'Sea Teal',
    top: '#4e8a8d',
    bottom: '#326367',
    fold: '#22474a',
    star: '#f2faf9',
  },
  indigo: {
    id: 'indigo',
    label: 'Night Indigo',
    top: '#586aa0',
    bottom: '#3c4b7c',
    fold: '#2a355b',
    star: '#f4f6fd',
  },
  plum: {
    id: 'plum',
    label: 'Royal Plum',
    top: '#875c88',
    bottom: '#623d63',
    fold: '#462a48',
    star: '#fbf4fc',
  },
}

export const VERSE_VIGNETTE_OPTIONS: ReadonlyArray<{ id: VerseVignetteId; label: string }> = [
  { id: 'lantern', label: 'Lantern & Books' },
  { id: 'scroll', label: 'Wax-Sealed Scroll' },
  { id: 'signpost', label: 'Crossroads Post' },
  { id: 'archway', label: 'Garden Archway' },
  { id: 'castle', label: 'Distant Citadel' },
  { id: 'compass', label: 'Brass Compass' },
  { id: 'quill', label: 'Quill & Inkwell' },
  { id: 'moon', label: 'Crescent Night' },
  { id: 'key', label: 'Ancient Key' },
  { id: 'ship', label: 'Galleon' },
  { id: 'crown', label: 'Crown' },
  { id: 'blades', label: 'Crossed Blades' },
  { id: 'none', label: 'No Art' },
]

export function MastheadBookEmblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 36" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M14 27C19 25 26 25 32 29C38 25 45 25 50 27V14C45 12 38 12 32 16C26 12 19 12 14 14V27Z"
          fill="hsl(var(--studio-paper))"
          strokeWidth="1.4"
        />
        <path d="M12 29C19 27 26 27.5 32 31C38 27.5 45 27 52 29" strokeWidth="1.2" />
        <path d="M32 16V30" strokeWidth="1.2" />
        <path d="M18 18C22 17.2 26 17.5 29 19" strokeWidth="1" opacity="0.65" />
        <path d="M18 22C22 21.2 26 21.5 29 23" strokeWidth="1" opacity="0.65" />
        <path d="M46 18C42 17.2 38 17.5 35 19" strokeWidth="1" opacity="0.65" />
        <path d="M46 22C42 21.2 38 21.5 35 23" strokeWidth="1" opacity="0.65" />
      </g>
      <g fill="hsl(var(--theme-secondary))">
        <path d="M32 2L33.2 5.4L36.5 6.5L33.2 7.6L32 11L30.8 7.6L27.5 6.5L30.8 5.4Z" />
        <path d="M22 6L22.7 7.8L24.5 8.5L22.7 9.2L22 11L21.3 9.2L19.5 8.5L21.3 7.8Z" opacity="0.85" />
        <path d="M42 5.5L42.7 7.3L44.5 8L42.7 8.7L42 10.5L41.3 8.7L39.5 8L41.3 7.3Z" opacity="0.85" />
      </g>
    </svg>
  )
}

export function MastheadSprigDivider({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 20" fill="none" className={className} aria-hidden="true">
      <line x1="6" y1="10" x2="88" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <line x1="132" y1="10" x2="214" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <g fill="hsl(var(--brand-green))" opacity="0.8">
        <path d="M110 15C108 10 103 7 97 7C99 12 104 15 110 15Z" />
        <path d="M110 15C112 10 117 7 123 7C121 12 116 15 110 15Z" />
        <path d="M110 14C108.5 9.5 108.5 5.5 110 3C111.5 5.5 111.5 9.5 110 14Z" />
      </g>
    </svg>
  )
}

export function TimelineBackdropArt() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Subtle parchment/desk radial sheen */}
      <div
        className="absolute inset-0 opacity-60 dark:opacity-40"
        style={{
          background:
            'radial-gradient(ellipse at 32% 18%, hsl(var(--studio-paper) / 0.72) 0%, transparent 58%), radial-gradient(ellipse at 78% 72%, hsl(var(--theme-secondary) / 0.08) 0%, transparent 55%)',
        }}
      />

      {/* Rolling misty hills + distant fairytale castle along bottom-right */}
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-[42%] w-full opacity-55 dark:opacity-35"
      >
        <path
          d="M0 340C210 290 360 350 610 315C850 280 1010 230 1230 250C1340 260 1400 280 1440 270V420H0Z"
          fill="hsl(var(--studio-edge) / 0.28)"
        />
        <path
          d="M0 370C260 335 450 375 720 330C970 290 1170 295 1440 220V420H0Z"
          fill="hsl(var(--brand-green) / 0.11)"
        />
        <path
          d="M0 392C330 355 620 400 920 368C1140 345 1290 328 1440 332V420H0Z"
          fill="hsl(var(--theme-secondary) / 0.14)"
        />
        {/* Distant citadel silhouette nestled above eastern hills */}
        <g transform="translate(1205, 138)" fill="hsl(var(--theme-secondary) / 0.26)">
          <rect x="28" y="48" width="64" height="58" rx="1" />
          <rect x="14" y="58" width="16" height="48" />
          <polygon points="12,58 22,34 32,58" />
          <rect x="44" y="28" width="22" height="78" />
          <polygon points="41,28 55,2 69,28" />
          <rect x="76" y="40" width="18" height="66" />
          <polygon points="73,40 85,18 97,40" />
          <rect x="94" y="62" width="14" height="44" />
          <polygon points="92,62 101,43 110,62" />
          <rect x="53" y="42" width="4" height="7" rx="2" fill="hsl(var(--studio-paper) / 0.7)" />
          <rect x="83" y="52" width="3.5" height="6" rx="1.75" fill="hsl(var(--studio-paper) / 0.7)" />
          <rect x="20" y="68" width="3" height="5" rx="1.5" fill="hsl(var(--studio-paper) / 0.65)" />
        </g>
        {/* Soft hillside tree clusters */}
        <g fill="hsl(var(--brand-green) / 0.18)">
          <circle cx="1115" cy="348" r="10" />
          <circle cx="1128" cy="344" r="13" />
          <circle cx="1142" cy="349" r="9" />
          <circle cx="1175" cy="342" r="11" />
          <circle cx="1189" cy="347" r="8" />
        </g>
      </svg>

      {/* Bottom-left botanical olive sprig silhouette */}
      <svg
        viewBox="0 0 260 220"
        className="absolute bottom-0 left-0 h-52 w-60 opacity-45 dark:opacity-30"
        fill="none"
      >
        <path
          d="M12 214C46 172 82 128 118 82"
          stroke="hsl(var(--brand-green))"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M44 176C48 134 62 96 86 60"
          stroke="hsl(var(--brand-green))"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <g fill="hsl(var(--brand-green) / 0.65)">
          <path d="M68 148C54 134 38 132 24 140C38 154 54 156 68 148Z" />
          <path d="M84 128C98 114 114 114 126 122C112 134 96 136 84 128Z" />
          <path d="M102 104C90 90 76 86 62 92C72 106 88 112 102 104Z" />
          <path d="M116 84C118 68 128 54 142 48C142 64 132 78 116 84Z" />
          <path d="M56 122C42 110 26 108 14 116C26 130 42 132 56 122Z" />
          <path d="M74 86C62 72 48 66 36 70C44 86 58 92 74 86Z" />
          <path d="M84 64C84 48 92 34 106 28C106 44 98 56 84 64Z" />
        </g>
      </svg>

      {/* Subtle twinkling star accents & sweeping golden arc */}
      <svg
        viewBox="0 0 1440 820"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-55 dark:opacity-50"
        fill="none"
      >
        <path
          d="M1155 430C1245 390 1335 398 1410 442"
          stroke="hsl(var(--theme-secondary) / 0.35)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <g fill="hsl(var(--theme-secondary))">
          <path d="M126 420L128 426L134 428L128 430L126 436L124 430L118 428L124 426Z" opacity="0.65" />
          <path d="M104 446L105.5 450L109.5 451.5L105.5 453L104 457L102.5 453L98.5 451.5L102.5 450Z" opacity="0.45" />
          <path d="M150 448L151.4 451.5L155 453L151.4 454.5L150 458L148.6 454.5L145 453L148.6 451.5Z" opacity="0.5" />
          <path d="M1292 246L1294.5 253L1301.5 255.5L1294.5 258L1292 265L1289.5 258L1282.5 255.5L1289.5 253Z" opacity="0.72" />
          <path d="M1324 294L1326 299L1331 301L1326 303L1324 308L1322 303L1317 301L1322 299Z" opacity="0.55" />
          <path d="M1268 304L1269.5 308L1273.5 309.5L1269.5 311L1268 315L1266.5 311L1262.5 309.5L1266.5 308Z" opacity="0.45" />
          <path d="M1295 404L1297 410L1303 412L1297 414L1295 420L1293 414L1287 412L1293 410Z" opacity="0.75" />
        </g>
      </svg>
    </div>
  )
}

export function TimelineVignette({
  id,
  className,
}: {
  id: VerseVignetteId
  className?: string
}) {
  const rawUid = useId()
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '')

  if (id === 'none') return null

  switch (id) {
    case 'lantern':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-glow`} cx="50%" cy="40%" r="48%">
              <stop offset="0%" stopColor="#ffe79a" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#eab755" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#eab755" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-book1`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#c5baa4" />
              <stop offset="100%" stopColor="#9f937a" />
            </linearGradient>
            <linearGradient id={`${uid}-book2`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#a7987e" />
              <stop offset="100%" stopColor="#7f715a" />
            </linearGradient>
          </defs>
          <ellipse cx="56" cy="91" rx="38" ry="7" fill="#8b7d65" opacity="0.16" />
          <g fill="#8c996b" opacity="0.55">
            <path d="M77 52C85 45 92 43 97 45C92 52 84 55 77 52Z" />
            <path d="M81 64C90 61 97 62 101 66C94 70 86 70 81 64Z" />
            <path d="M35 64C27 59 20 59 16 63C21 68 29 69 35 64Z" />
          </g>
          {/* Stacked antique volumes */}
          <rect x="20" y="79" width="70" height="12" rx="3" fill={`url(#${uid}-book2)`} stroke="#5d5240" strokeWidth="1" />
          <rect x="24" y="81.5" width="60" height="6.5" rx="1.5" fill="#f3ead8" opacity="0.88" />
          <rect x="24" y="68" width="62" height="11.5" rx="3" fill={`url(#${uid}-book1)`} stroke="#5d5240" strokeWidth="1" />
          <rect x="28" y="70.5" width="53" height="6" rx="1.5" fill="#f7f0e2" opacity="0.92" />
          {/* Ambient lantern halo */}
          <circle cx="55" cy="44" r="32" fill={`url(#${uid}-glow)`} />
          {/* Brass lantern */}
          <path d="M47 22C47 16 63 16 63 22" stroke="#5b4d3c" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M44 26L55 19L66 26Z" fill="#6b5c49" stroke="#473b2d" strokeWidth="1" />
          <rect x="42" y="26" width="26" height="4" rx="1.5" fill="#594a39" />
          <rect x="44" y="30" width="22" height="29" rx="3" fill="#fff3ca" stroke="#594a39" strokeWidth="1.2" />
          <path d="M55 34C59 40 59 46 55 49C51 46 51 40 55 34Z" fill="#f29f24" />
          <path d="M55 38C57 42 57 45 55 47C53 45 53 42 55 38Z" fill="#fff7d6" />
          <line x1="50" y1="30" x2="50" y2="59" stroke="#594a39" strokeWidth="1.2" />
          <line x1="60" y1="30" x2="60" y2="59" stroke="#594a39" strokeWidth="1.2" />
          <rect x="41" y="59" width="28" height="5" rx="2" fill="#594a39" />
          <rect x="37" y="64" width="36" height="4.5" rx="2" fill="#6d5c48" />
        </svg>
      )

    case 'scroll':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-parch`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fbf4e2" />
              <stop offset="100%" stopColor="#dfcfad" />
            </linearGradient>
            <linearGradient id={`${uid}-seal`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#b9634b" />
              <stop offset="100%" stopColor="#7f3425" />
            </linearGradient>
          </defs>
          <ellipse cx="56" cy="89" rx="40" ry="7" fill="#8b7d65" opacity="0.16" />
          <g fill="#7d8f5d" opacity="0.72">
            <path d="M72 34C74 23 82 17 91 16C88 26 80 32 72 34Z" />
            <path d="M74 36C85 33 93 34 99 39C90 43 81 42 74 36Z" />
          </g>
          {/* Underlying parchment sheet */}
          <path
            d="M22 36L60 28L67 66L28 74Z"
            fill={`url(#${uid}-parch)`}
            stroke="#8a7757"
            strokeWidth="1.1"
          />
          <path d="M30 47C38 44 45 47 52 44M32 56C40 53 47 56 54 53M34 64C41 62 46 64 51 62" stroke="#998460" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          {/* Rolled parchment cylinder */}
          <path
            d="M52 29L86 67C91 72 80 86 73 80L39 42C34 36 45 23 52 29Z"
            fill={`url(#${uid}-parch)`}
            stroke="#7d694b"
            strokeWidth="1.2"
          />
          <ellipse cx="80" cy="74" rx="8" ry="6" transform="rotate(-40 80 74)" fill="#c9b48d" stroke="#7d694b" strokeWidth="1.1" />
          <circle cx="80" cy="74" r="2.2" fill="#6f5a3f" />
          {/* Crimson star wax seal */}
          <circle cx="67" cy="57" r="9.5" fill={`url(#${uid}-seal)`} stroke="#5d2217" strokeWidth="1" />
          <circle cx="67" cy="57" r="6.8" stroke="#e9b88e" strokeWidth="0.9" opacity="0.6" />
          <path d="M67 52L68.2 55.6L71.8 56.8L68.2 58L67 61.5L65.8 58L62.2 56.8L65.8 55.6Z" fill="#fcecd7" />
        </svg>
      )

    case 'signpost':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-wood`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#c9ba98" />
              <stop offset="100%" stopColor="#948361" />
            </linearGradient>
          </defs>
          <ellipse cx="56" cy="91" rx="34" ry="6" fill="#7c875e" opacity="0.2" />
          {/* Wooden post */}
          <rect x="51" y="20" width="8.5" height="68" rx="3" fill={`url(#${uid}-wood)`} stroke="#5f513a" strokeWidth="1.1" />
          {/* Top right-pointing sign */}
          <path d="M41 28H84L94 34L84 40H41Z" fill={`url(#${uid}-wood)`} stroke="#5f513a" strokeWidth="1.1" strokeLinejoin="round" />
          {/* Middle left-pointing sign */}
          <path d="M72 44H24L14 50L24 56H72Z" fill="#d9cbb0" stroke="#5f513a" strokeWidth="1.1" strokeLinejoin="round" />
          {/* Lower right-pointing sign */}
          <path d="M42 58H79L87 63L79 68H42Z" fill="#cfc1a3" stroke="#5f513a" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="55.2" cy="34" r="1.4" fill="#5f513a" />
          <circle cx="55.2" cy="50" r="1.4" fill="#5f513a" />
          {/* Stones & grass tufts around base */}
          <g fill="#7d8f56" opacity="0.82">
            <path d="M36 90C33 82 28 77 24 75C28 80 30 85 30 90Z" />
            <path d="M40 90C41 81 44 74 48 70C46 77 45 84 45 90Z" />
            <path d="M70 90C72 82 77 77 83 75C78 80 76 85 76 90Z" />
            <path d="M64 90C63 83 65 78 68 74C67 80 67 85 68 90Z" />
          </g>
          <ellipse cx="44" cy="89" rx="7" ry="4.5" fill="#b4aa97" stroke="#6f6656" strokeWidth="0.9" />
          <ellipse cx="67" cy="90" rx="5.5" ry="3.8" fill="#a59b89" stroke="#6f6656" strokeWidth="0.9" />
        </svg>
      )

    case 'archway':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-sun`} cx="50%" cy="45%" r="52%">
              <stop offset="0%" stopColor="#fff9d8" />
              <stop offset="65%" stopColor="#cde0ab" />
              <stop offset="100%" stopColor="#8eab72" />
            </radialGradient>
            <linearGradient id={`${uid}-stone`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d4ccb8" />
              <stop offset="100%" stopColor="#9f9580" />
            </linearGradient>
          </defs>
          <ellipse cx="55" cy="92" rx="38" ry="6" fill="#7b865f" opacity="0.2" />
          {/* Sunlit forest passage */}
          <path d="M35 88V48C35 33 44 24 55 24C66 24 75 33 75 48V88Z" fill={`url(#${uid}-sun)`} />
          <path d="M47 88C49 76 52 67 55 60C58 67 61 76 63 88Z" fill="#ede4ca" opacity="0.9" />
          {/* Stone archway piers */}
          <path
            d="M23 90V47C23 24 37 12 55 12C73 12 87 24 87 47V90H75V48C75 33 66 24 55 24C44 24 35 33 35 48V90Z"
            fill={`url(#${uid}-stone)`}
            stroke="#6a604e"
            strokeWidth="1.2"
          />
          {/* Stone block mortar hints */}
          <path d="M23 64H35M23 76H35M75 62H87M75 75H87M55 12V24" stroke="#6a604e" strokeWidth="0.9" opacity="0.55" />
          {/* Trailing ivy & meadow grass */}
          <g fill="#6d834b" opacity="0.88">
            <circle cx="33" cy="24" r="6" />
            <circle cx="42" cy="18" r="5" />
            <circle cx="28" cy="34" r="5" />
            <circle cx="77" cy="26" r="5.5" />
            <circle cx="84" cy="37" r="4.5" />
            <path d="M20 90C23 80 28 74 34 73C30 79 28 84 28 90Z" />
            <path d="M89 90C86 80 81 74 75 73C79 79 81 84 81 90Z" />
          </g>
        </svg>
      )

    case 'castle':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-keep`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#dfd6c3" />
              <stop offset="100%" stopColor="#a79b83" />
            </linearGradient>
          </defs>
          <ellipse cx="55" cy="91" rx="38" ry="6" fill="#7c7361" opacity="0.18" />
          <rect x="26" y="48" width="58" height="40" rx="2" fill={`url(#${uid}-keep)`} stroke="#635847" strokeWidth="1.1" />
          <rect x="18" y="54" width="14" height="34" fill={`url(#${uid}-keep)`} stroke="#635847" strokeWidth="1.1" />
          <polygon points="16,54 25,35 34,54" fill="#9a5449" stroke="#5b322b" strokeWidth="1" />
          <rect x="78" y="54" width="14" height="34" fill={`url(#${uid}-keep)`} stroke="#635847" strokeWidth="1.1" />
          <polygon points="76,54 85,35 94,54" fill="#9a5449" stroke="#5b322b" strokeWidth="1" />
          <rect x="44" y="34" width="22" height="54" fill="#e6decb" stroke="#635847" strokeWidth="1.1" />
          <polygon points="41,34 55,14 69,34" fill="#8f4a40" stroke="#5b322b" strokeWidth="1" />
          <path d="M49 88V72C49 68 61 68 61 72V88Z" fill="#5e4b3a" />
          <rect x="53" y="45" width="4" height="8" rx="2" fill="#fce49b" stroke="#635847" strokeWidth="0.8" />
        </svg>
      )

    case 'compass':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <ellipse cx="55" cy="90" rx="32" ry="6" fill="#7c7361" opacity="0.16" />
          <circle cx="55" cy="52" r="29" fill="#d9be83" stroke="#6b542b" strokeWidth="1.5" />
          <circle cx="55" cy="52" r="24" fill="#faf3df" stroke="#8b703d" strokeWidth="1.1" />
          <circle cx="55" cy="18" r="5" stroke="#6b542b" strokeWidth="2.2" />
          <path d="M55 30L60 52L55 74L50 52Z" fill="#9e433a" stroke="#59231d" strokeWidth="0.8" />
          <path d="M55 30L60 52H50Z" fill="#c3574c" />
          <path d="M33 52L55 47L77 52L55 57Z" fill="#9a8357" opacity="0.7" />
          <circle cx="55" cy="52" r="3.2" fill="#e6c473" stroke="#5e4921" strokeWidth="1" />
        </svg>
      )

    case 'quill':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <ellipse cx="56" cy="90" rx="34" ry="6" fill="#7c7361" opacity="0.16" />
          {/* Feather quill */}
          <path
            d="M46 69C54 44 68 25 89 15C85 38 74 56 54 68Z"
            fill="#f7efdd"
            stroke="#7d6e56"
            strokeWidth="1.2"
          />
          <path d="M44 74C56 54 69 36 86 19" stroke="#6e5a41" strokeWidth="1.5" strokeLinecap="round" />
          {/* Inkwell bottle */}
          <path d="M32 63H56L61 87H27Z" fill="#4f6072" stroke="#313c47" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="37" y="55" width="14" height="8" rx="1.5" fill="#63788e" stroke="#313c47" strokeWidth="1.1" />
          <rect x="35" y="53" width="18" height="3.5" rx="1.5" fill="#d3b26f" stroke="#5f4a22" strokeWidth="0.9" />
          <circle cx="48" cy="76" r="4.5" fill="#f3ebd8" opacity="0.24" />
        </svg>
      )

    case 'moon':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <circle cx="55" cy="52" r="34" fill="#5e6ca3" opacity="0.16" />
          <path
            d="M64 22C47 24 36 37 36 53C36 69 49 82 65 82C72 82 78 79 83 75C76 76 70 74 64 70C54 63 51 48 56 36C59 30 61 25 64 22Z"
            fill="#edd084"
            stroke="#8a6c2d"
            strokeWidth="1.2"
          />
          <g fill="#d5a94c">
            <path d="M76 30L78 36L84 38L78 40L76 46L74 40L68 38L74 36Z" />
            <path d="M27 36L28.5 40L32.5 41.5L28.5 43L27 47L25.5 43L21.5 41.5L25.5 40Z" opacity="0.8" />
            <circle cx="72" cy="58" r="2" opacity="0.85" />
          </g>
        </svg>
      )

    case 'key':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <ellipse cx="55" cy="89" rx="34" ry="6" fill="#7c7361" opacity="0.16" />
          <g transform="rotate(-32 55 52)">
            <circle cx="34" cy="52" r="13" stroke="#9e7a34" strokeWidth="4.2" fill="#e6c477" fillOpacity="0.28" />
            <circle cx="34" cy="52" r="6" stroke="#6d511b" strokeWidth="1.2" />
            <rect x="46" y="49.5" width="42" height="5" rx="2" fill="#cfa653" stroke="#6d511b" strokeWidth="1" />
            <path d="M73 54.5V65H78V54.5M81 54.5V62H85V54.5" fill="#cfa653" stroke="#6d511b" strokeWidth="1" />
          </g>
        </svg>
      )

    case 'ship':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          {/* Gentle sea waves */}
          <path d="M18 82C28 77 38 86 48 82C58 77 68 86 78 82C86 78 91 81 94 83" stroke="#4f8892" strokeWidth="2.2" strokeLinecap="round" opacity="0.72" />
          {/* Hull */}
          <path d="M24 66H86L76 80H34Z" fill="#8b6948" stroke="#543c26" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Mast & sails */}
          <line x1="54" y1="20" x2="54" y2="66" stroke="#543c26" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M54 24C70 30 74 44 54 57Z" fill="#fbf3df" stroke="#85755a" strokeWidth="1.1" />
          <path d="M51 31C37 36 35 47 51 56Z" fill="#efe4ca" stroke="#85755a" strokeWidth="1.1" />
          <path d="M54 20L66 23L54 27Z" fill="#b44b4b" />
        </svg>
      )

    case 'crown':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <ellipse cx="55" cy="86" rx="34" ry="6" fill="#7c7361" opacity="0.18" />
          <path
            d="M23 72L19 36L40 53L55 27L70 53L91 36L87 72Z"
            fill="#dfc06d"
            stroke="#73571a"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="23" y="70" width="64" height="8" rx="2.5" fill="#c7a147" stroke="#73571a" strokeWidth="1.2" />
          <circle cx="55" cy="59" r="4" fill="#aa3e45" stroke="#5e1f24" strokeWidth="0.9" />
          <circle cx="38" cy="61" r="2.8" fill="#4f8391" />
          <circle cx="72" cy="61" r="2.8" fill="#4f8391" />
        </svg>
      )

    case 'blades':
      return (
        <svg viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
          <ellipse cx="55" cy="88" rx="32" ry="6" fill="#7c7361" opacity="0.16" />
          <g transform="rotate(38 55 52)">
            <polygon points="52,18 58,18 59,66 51,66" fill="#dce1e6" stroke="#56606a" strokeWidth="1.1" />
            <rect x="42" y="65" width="26" height="4.5" rx="2" fill="#c6a256" stroke="#5f4a1d" strokeWidth="1" />
            <rect x="52.5" y="69.5" width="5" height="14" rx="1.5" fill="#72523a" />
          </g>
          <g transform="rotate(-38 55 52)">
            <polygon points="52,18 58,18 59,66 51,66" fill="#ced5dc" stroke="#56606a" strokeWidth="1.1" />
            <rect x="42" y="65" width="26" height="4.5" rx="2" fill="#c6a256" stroke="#5f4a1d" strokeWidth="1" />
            <rect x="52.5" y="69.5" width="5" height="14" rx="1.5" fill="#72523a" />
          </g>
        </svg>
      )

    default:
      return null
  }
}
