import { useEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Check, Compass } from 'lucide-react'
import { TUTORIAL_STEPS, type TutorialAction } from '../../../../shared/tutorial'
import Modal from '../ui/Modal'
import { Button } from '../ui/primitives'
import { cn } from '../../utils'

export default function StudioTutorial({ open, step, hasBook, onPause, onSkip, onStep, onComplete, onTry }: {
  open: boolean; step: number; hasBook: boolean
  onPause: () => void; onSkip: () => void; onStep: (step: number) => void; onComplete: () => void
  onTry: (action: TutorialAction) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => heading.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, step])
  const current = TUTORIAL_STEPS[step] ?? TUTORIAL_STEPS[0]
  const isLast = step === TUTORIAL_STEPS.length - 1
  return <Modal isOpen={open} onClose={onPause} title="Your studio, step by step" size="3xl" className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden">
    <div className="flex min-h-0 flex-col gap-5">
      <p role="status" className="shrink-0 text-xs text-surface-400">Step {step + 1} of {TUTORIAL_STEPS.length} · Close to pause; reopen Tutorial to continue.</p>
      <div className="grid min-h-0 gap-5 overflow-auto sm:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Tutorial steps">
          <ol className="flex gap-1 overflow-x-auto sm:flex-col">
            {TUTORIAL_STEPS.map((item, index) => <li key={item.id} className="shrink-0">
              <button type="button" aria-current={index === step ? 'step' : undefined} onClick={() => onStep(index)}
                className={cn('flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500', index === step ? 'bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]' : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100')}>
                <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current">{index + 1}</span>{item.title}
              </button>
            </li>)}
          </ol>
        </nav>
        <article className="min-w-0 space-y-4 pb-1">
          <div>
            <Compass aria-hidden="true" className="mb-3 h-7 w-7 text-[hsl(var(--brand-green))]" />
            <h3 ref={heading} tabIndex={-1} className="font-serif text-2xl font-semibold text-surface-100 outline-none">{current.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-surface-300">{current.summary}</p>
          </div>
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-surface-200">
            {current.instructions.map(instruction => <li key={instruction}>{instruction}</li>)}
          </ol>
          <p className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900/50 p-3 text-xs leading-relaxed text-surface-300">{current.tip}</p>
          <div className="flex flex-wrap gap-2">
            {current.actions.map(action => <Button key={action.action} variant="secondary" size="sm" disabled={action.needsBook && !hasBook} onClick={() => onTry(action.action)}>{action.label}<ArrowRight aria-hidden="true" className="h-3.5 w-3.5" /></Button>)}
          </div>
          {!hasBook && current.actions.some(action => action.needsBook) && <p className="text-xs text-surface-400">Open a story from the library to try this step. You can keep reading the guide now.</p>}
          <p className="text-xs text-surface-400">Opening a screen pauses this guide so you can try it. Your step is remembered on this device.</p>
        </article>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[hsl(var(--studio-edge))] pt-4">
        <Button variant="ghost" size="sm" onClick={onSkip}>Skip tutorial</Button>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={step === 0} onClick={() => onStep(step - 1)}><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />Back</Button>
          <Button variant="primary" size="sm" onClick={isLast ? onComplete : () => onStep(step + 1)}>{isLast ? 'Finish tutorial' : 'Next'}{isLast ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}</Button>
        </div>
      </footer>
    </div>
  </Modal>
}
