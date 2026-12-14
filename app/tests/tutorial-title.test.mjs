import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'wyt-guide-title-'))
let model, field, guide, hook

async function bundle(entry, name, replacements = {}) {
  const outfile = join(temp, name + '.cjs')
  await esbuild.build({ entryPoints: [join(appDir, entry)], outfile, bundle: true, platform: 'node', format: 'cjs',
    plugins: [{ name: 'tutorial-test-boundaries', setup(build) {
      build.onResolve({ filter: /.*/ }, args => Object.hasOwn(replacements, args.path) ? { path: args.path, namespace: 'tutorial-test' } : undefined)
      build.onLoad({ filter: /.*/, namespace: 'tutorial-test' }, args => ({ contents: replacements[args.path], loader: 'js', resolveDir: appDir }))
    } }],
  })
  return require(outfile)
}

before(async () => {
  const react = require.resolve('react').replace(/\\/g, '/')
  model = await bundle('src/shared/tutorial.ts', 'model')
  field = await bundle('src/renderer/src/components/editor/ChapterTitleField.tsx', 'title', {
    react: `export * from ${JSON.stringify(react)}; export const useRef = current => ({ current }); export const useLayoutEffect = () => {}; export const useCallback = fn => fn;`,
  })
  guide = await bundle('src/renderer/src/components/tutorial/StudioTutorial.tsx', 'guide', {
    react: `export * from ${JSON.stringify(react)}; export const useRef = current => ({ current }); export const useEffect = () => {};`,
    '../ui/Modal': `import { createElement } from ${JSON.stringify(react)}; export default props => props.isOpen ? createElement('section', { 'aria-label': props.title }, props.children) : null;`,
  })
  hook = await bundle('src/renderer/src/hooks/useTutorial.ts', 'hook', {
    react: `export const useCallback = fn => fn;
      export const useState = init => { const h = globalThis.__wytGuideHook; if (!h.initialized) { h.value = init(); h.initialized = true }; return [h.value, next => { h.value = next }] };
      export const useEffect = (effect, deps) => { const h = globalThis.__wytGuideHook; const key = JSON.stringify(deps); if (key !== h.key) { h.effect = effect; h.key = key } };`,
  })
})

after(() => { assert.equal(dirname(temp), tmpdir()); rmSync(temp, { recursive: true, force: true }) })

describe('Chapter headings and in-app tutorial', () => {
  it('keeps long titles in a wrapping textarea and normalizes pasted line breaks', () => {
    const title = 'Chapter 1: Embers on the Breakwater — ' + 'LongUnbrokenHeading'.repeat(10)
    const changes = []
    const element = field.default({ value: title, onChange: value => changes.push(value), onCommit() {}, onCancel() {}, onEnter() {} })
    assert.equal(element.type, 'textarea')
    assert.equal(element.props.value, title)
    assert.equal(element.props.wrap, 'soft')
    assert.equal(element.props.style.overflowWrap, 'anywhere')
    element.props.onChange({ target: { value: 'Chapter 1\r\nA new beginning' } })
    assert.deepEqual(changes, ['Chapter 1 A new beginning'])
  })

  it('commits once on Enter, cancels Escape without a blur save, and respects IME composition', () => {
    const calls = []
    const element = field.default({ value: 'Draft title', onChange() {}, onCommit: value => calls.push(['commit', value]), onCancel: () => calls.push(['cancel']), onEnter: () => calls.push(['focus']) })
    const target = { value: 'Draft title', blur() { element.props.onBlur({ currentTarget: target }) } }
    const press = (key, isComposing = false) => element.props.onKeyDown({ key, nativeEvent: { isComposing }, currentTarget: target, preventDefault() {}, stopPropagation() {} })
    press('Enter', true)
    assert.deepEqual(calls, [])
    press('Enter')
    assert.deepEqual(calls, [['commit', 'Draft title'], ['focus']])
    calls.length = 0
    press('Escape')
    assert.deepEqual(calls, [['cancel']])
    element.props.onBlur({ currentTarget: { value: 'Next title' } })
    assert.deepEqual(calls.at(-1), ['commit', 'Next title'])
  })

  it('stores versioned progress separately per profile and rejects invalid saved state', () => {
    const data = new Map()
    const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
    model.writeTutorialProgress(storage, 'local-guest', { status: 'in-progress', step: 3 })
    assert.deepEqual(model.readTutorialProgress(storage, 'local-guest'), { status: 'in-progress', step: 3 })
    assert.equal(model.readTutorialProgress(storage, 'another-user').status, 'unseen')
    for (const value of ['{', JSON.stringify({ version: 99, status: 'completed', step: 0 }), JSON.stringify({ version: 1, status: 'in-progress', step: 500 })]) {
      storage.setItem('wyt-tutorial-v1:local-guest', value)
      assert.deepEqual(model.readTutorialProgress(storage, 'local-guest'), { status: 'unseen', step: 0 })
    }
    const blocked = { getItem() { throw new Error('Storage blocked') }, setItem() { throw new Error('Storage full') } }
    assert.doesNotThrow(() => model.writeTutorialProgress(blocked, 'local-guest', { status: 'dismissed', step: 0 }))
    assert.equal(model.readTutorialProgress(blocked, 'local-guest').status, 'unseen')
  })

  it('pauses/resumes, finishes/replays, skips, and resets open state when the profile changes', () => {
    const previous = globalThis.window
    const data = new Map()
    globalThis.window = { localStorage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) } }
    globalThis.__wytGuideHook = {}
    const render = owner => hook.useTutorial(owner)
    const settle = owner => { globalThis.__wytGuideHook.effect?.(); return render(owner) }
    try {
      let state = render('local-guest'); state = settle('local-guest')
      assert.equal(state.open, false)
      state.start(); state = render('local-guest')
      state.goTo(3); state = render('local-guest')
      state.pause(); state = render('local-guest')
      assert.equal(state.open, false)
      state.start(); state = render('local-guest')
      assert.equal(state.progress.step, 3)
      state.complete(); state = render('local-guest')
      assert.equal(state.progress.status, 'completed')
      state.start(); state = render('local-guest')
      assert.equal(state.progress.step, 0)
      state.dismiss(); state = render('local-guest')
      assert.equal(state.progress.status, 'dismissed')
      state.start(); state = render('local-guest')
      state.goTo(4)
      state = render('another-user')
      assert.equal(state.open, false)
      state = settle('another-user')
      assert.equal(state.progress.status, 'unseen')
      state = render('local-guest'); state = settle('local-guest')
      assert.equal(state.progress.step, 4)
      assert.equal(state.open, false)
    } finally {
      if (previous === undefined) delete globalThis.window
      else globalThis.window = previous
      delete globalThis.__wytGuideHook
    }
  })

  it('renders every tutorial step with progress, skip and appropriate workspace requirements', () => {
    const { createElement } = require('react')
    const { renderToStaticMarkup } = require('react-dom/server')
    const callbacks = { onPause() {}, onSkip() {}, onStep() {}, onComplete() {}, onTry() {} }
    for (const [step, item] of model.TUTORIAL_STEPS.entries()) {
      const html = renderToStaticMarkup(createElement(guide.default, { ...callbacks, open: true, step, hasBook: false }))
      assert.match(html, /Skip tutorial/)
      assert.ok(html.includes(`Step ${step + 1} of ${model.TUTORIAL_STEPS.length}`))
      assert.ok(html.includes(step === model.TUTORIAL_STEPS.length - 1 ? 'Finish tutorial' : 'Next'))
      if (item.actions.some(action => action.needsBook)) assert.match(html, /Open a story from the library/)
    }
    assert.equal(renderToStaticMarkup(createElement(guide.default, { ...callbacks, open: false, step: 0, hasBook: true })), '')
  })
})
