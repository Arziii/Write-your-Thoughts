import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { resolveSmartTypographyInput } from '../../../../../shared/smartTypography'
import { useEditorPrefsStore } from '../../../stores/editorPrefsStore'

export const smartTypographyPluginKey = new PluginKey('smartTypography')

export const SmartTypographyExtension = Extension.create({
  name: 'smartTypography',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: smartTypographyPluginKey,
        props: {
          handleTextInput(view, from, to, text) {
            if (!useEditorPrefsStore.getState().smartTypography) return false
            if (text.length !== 1) return false

            const { state } = view
            const $from = state.doc.resolve(from)
            if ($from.parent.type.name === 'codeBlock') return false

            const codeMark = state.schema.marks.code
            if (codeMark && $from.marks().some((mark) => mark.type === codeMark)) {
              return false
            }

            const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\uFFFC', '\uFFFC')
            const match = resolveSmartTypographyInput(textBefore, text)
            if (!match) return false

            const replaceFrom = Math.max(0, from - match.replaceCharsBefore)
            const tr = state.tr.insertText(match.replacement, replaceFrom, to)
            view.dispatch(tr)
            return true
          },
        },
      }),
    ]
  },
})
