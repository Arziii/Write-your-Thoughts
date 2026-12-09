import { useEffect, useMemo, useState } from 'react'
import { Bug, Check, Copy, ExternalLink, Mail } from 'lucide-react'
import Modal from './Modal'
import { Button, Input, Select, Textarea } from './primitives'
import { getRecentErrors, type CapturedErrorEntry } from '../../utils/errorLog'
import { useToastStore } from '../../stores/toastStore'

const REPO_ISSUES_NEW_URL = 'https://github.com/Arziii/Write-your-Thoughts/issues/new'
const SUPPORT_EMAIL = 'johnbalmedina30@gmail.com'

interface DiagnosticsInfo {
  appVersion: string
  electronVersion: string
  platform: string
  arch: string
  osRelease: string
}

export default function FeedbackModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { addToast } = useToastStore()
  const [category, setCategory] = useState<'bug' | 'feature' | 'ux'>('bug')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true)
  const [copied, setCopied] = useState(false)
  const [diagnostics, setDiagnostics] = useState<DiagnosticsInfo | null>(null)
  const [errors, setErrors] = useState<readonly CapturedErrorEntry[]>([])

  useEffect(() => {
    if (!isOpen) return
    setCopied(false)
    setErrors([...getRecentErrors()])
    void window.api.system.getDiagnostics().then(setDiagnostics).catch(() => {
      setDiagnostics({
        appVersion: '1.0.0',
        electronVersion: 'unknown',
        platform: navigator.platform || 'unknown',
        arch: 'unknown',
        osRelease: '',
      })
    })
  }, [isOpen])

  const categoryLabel = category === 'bug' ? 'Bug Report' : category === 'feature' ? 'Feature Request' : 'UX Feedback'

  const diagnosticMarkdown = useMemo(() => {
    const lines = [
      `App Version: ${diagnostics?.appVersion ?? 'unknown'}`,
      `Electron: ${diagnostics?.electronVersion ?? 'unknown'}`,
      `Platform: ${diagnostics?.platform ?? 'unknown'} (${diagnostics?.arch ?? 'unknown'}) ${diagnostics?.osRelease ?? ''}`.trim(),
      `Timestamp: ${new Date().toISOString()}`,
    ]
    if (errors.length > 0) {
      lines.push('', 'Recent Errors (Redacted):')
      for (const entry of errors.slice(-8)) {
        lines.push(`- [${entry.timestamp}] (${entry.source}) ${entry.message}`)
      }
    } else {
      lines.push('Recent Errors (Redacted): None captured in this session.')
    }
    return lines.join('\n')
  }, [diagnostics, errors])

  const fullReport = useMemo(() => {
    const parts = [
      `### ${categoryLabel}: ${title.trim() || '(Untitled)'}`,
      '',
      description.trim() || '_No additional details provided._',
    ]
    if (includeDiagnostics) {
      parts.push('', '### Environment & Diagnostics', '```', diagnosticMarkdown, '```')
    }
    return parts.join('\n')
  }, [categoryLabel, title, description, includeDiagnostics, diagnosticMarkdown])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullReport)
      setCopied(true)
      addToast('Feedback report copied to clipboard.', 'success')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      addToast('Could not copy report to clipboard.', 'error')
    }
  }

  function handleOpenIssue() {
    const issueTitle = `[${categoryLabel}] ${title.trim() || 'Feedback'}`
    const truncatedBody = fullReport.slice(0, 1800)
    const params = new URLSearchParams({
      title: issueTitle,
      body: truncatedBody,
    })
    window.open(`${REPO_ISSUES_NEW_URL}?${params.toString()}`, '_blank', 'noopener,noreferrer')
    onClose()
  }

  function handleEmailReport() {
    const subject = `[${categoryLabel}] ${title.trim() || 'Feedback'}`
    const truncatedBody = fullReport.slice(0, 1500)
    const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(truncatedBody)}`
    window.open(mailtoUrl, '_blank', 'noopener,noreferrer')
    onClose()
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Send Feedback / Report Bug" size="lg">
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900/60 p-3 text-xs text-surface-300">
          <Bug className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--brand-green))]" aria-hidden="true" />
          <p>
            Found a bug or have feedback? Open a pre-filled GitHub issue, email{' '}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              onClick={(e) => {
                e.preventDefault()
                handleEmailReport()
              }}
              className="font-medium text-surface-100 underline decoration-surface-500 underline-offset-2 transition-colors hover:text-[hsl(var(--brand-green))]"
            >
              {SUPPORT_EMAIL}
            </a>
            , or copy your report below. API keys and email addresses are automatically redacted from error logs.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr]">
          <div>
            <label className="mb-1 block text-xs font-medium text-surface-300">Category</label>
            <Select value={category} onChange={(e) => setCategory(e.target.value as 'bug' | 'feature' | 'ux')}>
              <option value="bug">Bug Report</option>
              <option value="feature">Feature Request</option>
              <option value="ux">UX Feedback</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-surface-300">Summary</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary (e.g. River stroke flickers when zoomed)"
              maxLength={120}
              autoFocus
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-surface-300">Details / Steps to Reproduce</label>
          <Textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What happened, what you expected, and how to reproduce it..."
          />
        </div>

        <div className="space-y-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 p-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-surface-200">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => setIncludeDiagnostics(e.target.checked)}
              className="accent-[hsl(var(--brand-green))]"
            />
            Include app version, OS details &amp; redacted session error log ({errors.length})
          </label>
          {includeDiagnostics && (
            <details className="text-[11px] text-surface-400">
              <summary className="cursor-pointer select-none hover:text-surface-200">Preview diagnostic payload</summary>
              <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap rounded bg-surface-900 p-2 font-mono text-[10px] text-surface-300">
                {diagnosticMarkdown}
              </pre>
            </details>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
            {copied ? <Check className="h-3.5 w-3.5 text-success-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Report'}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleEmailReport}>
            <Mail className="h-3.5 w-3.5" />
            Email Report
          </Button>
          <Button variant="primary" size="sm" onClick={handleOpenIssue}>
            <ExternalLink className="h-3.5 w-3.5" />
            Open GitHub Issue
          </Button>
        </div>
      </div>
    </Modal>
  )
}
