import { useCallback, useEffect, useState } from 'react'
import { EMPTY_TUTORIAL_PROGRESS, TUTORIAL_STEPS, readTutorialProgress, writeTutorialProgress, type TutorialProgress } from '../../../shared/tutorial'

function storage(): Storage | null { try { return window.localStorage } catch { return null } }

export function useTutorial(owner?: string) {
  const [session, setSession] = useState<{ owner?: string; progress: TutorialProgress; open: boolean }>(() => ({
    owner, progress: owner ? readTutorialProgress(storage(), owner) : { ...EMPTY_TUTORIAL_PROGRESS }, open: false,
  }))
  useEffect(() => {
    setSession({ owner, progress: owner ? readTutorialProgress(storage(), owner) : { ...EMPTY_TUTORIAL_PROGRESS }, open: false })
  }, [owner])
  const progress = session.owner === owner ? session.progress : EMPTY_TUTORIAL_PROGRESS
  const update = useCallback((next: TutorialProgress, open: boolean) => {
    if (!owner) return
    writeTutorialProgress(storage(), owner, next)
    setSession({ owner, progress: next, open })
  }, [owner])
  const start = useCallback(() => update({ status: 'in-progress', step: progress.status === 'in-progress' ? progress.step : 0 }, true), [progress, update])
  const pause = useCallback(() => update({ ...progress, status: 'in-progress' }, false), [progress, update])
  const goTo = useCallback((step: number) => {
    if (Number.isInteger(step) && step >= 0 && step < TUTORIAL_STEPS.length) update({ status: 'in-progress', step }, true)
  }, [update])
  const dismiss = useCallback(() => update({ status: 'dismissed', step: 0 }, false), [update])
  const complete = useCallback(() => update({ status: 'completed', step: TUTORIAL_STEPS.length - 1 }, false), [update])
  return { progress, open: session.owner === owner && session.open, start, pause, goTo, dismiss, complete }
}
