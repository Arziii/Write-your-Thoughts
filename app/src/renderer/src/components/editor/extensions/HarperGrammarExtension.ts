import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { HarperIssue } from '../../../services/harperService'

export interface HarperGrammarPluginState {
  issues: HarperIssue[]
  decorations: DecorationSet
}

export const harperGrammarPluginKey = new PluginKey<HarperGrammarPluginState>('harperGrammar')

function getIssueCssClass(lintKind: string): string {
  const lower = lintKind.toLowerCase()
  if (lower.includes('spell')) return 'harper-issue harper-issue-spelling'
  if (lower.includes('style') || lower.includes('readability') || lower.includes('wordiness')) {
    return 'harper-issue harper-issue-style'
  }
  return 'harper-issue harper-issue-grammar'
}

function buildDecorations(doc: Parameters<typeof DecorationSet.create>[0], issues: HarperIssue[]): DecorationSet {
  const docSize = doc.content.size
  const items: Decoration[] = []
  for (const issue of issues) {
    if (issue.from < 0 || issue.to <= issue.from || issue.to > docSize) continue
    items.push(
      Decoration.inline(issue.from, issue.to, {
        class: getIssueCssClass(issue.lintKind),
        'data-harper-issue-id': issue.id,
        title: `${issue.lintKindPretty}: ${issue.message}`,
      })
    )
  }
  return DecorationSet.create(doc, items)
}

export const HarperGrammarExtension = Extension.create({
  name: 'harperGrammar',

  addProseMirrorPlugins() {
    return [
      new Plugin<HarperGrammarPluginState>({
        key: harperGrammarPluginKey,
        state: {
          init: () => ({
            issues: [],
            decorations: DecorationSet.empty,
          }),
          apply(tr, pluginState) {
            const meta = tr.getMeta(harperGrammarPluginKey) as
              | { issues: HarperIssue[] }
              | undefined
            if (meta && Array.isArray(meta.issues)) {
              return {
                issues: meta.issues,
                decorations: buildDecorations(tr.doc, meta.issues),
              }
            }
            if (tr.docChanged && pluginState.issues.length > 0) {
              const mappedIssues = pluginState.issues
                .map((issue) => {
                  const mappedFrom = tr.mapping.map(issue.from, 1)
                  const mappedTo = tr.mapping.map(issue.to, -1)
                  return { ...issue, from: mappedFrom, to: mappedTo }
                })
                .filter((issue) => issue.to > issue.from && issue.to <= tr.doc.content.size)
              return {
                issues: mappedIssues,
                decorations: pluginState.decorations.map(tr.mapping, tr.doc),
              }
            }
            return pluginState
          },
        },
        props: {
          decorations(state) {
            return harperGrammarPluginKey.getState(state)?.decorations ?? DecorationSet.empty
          },
        },
      }),
    ]
  },
})
