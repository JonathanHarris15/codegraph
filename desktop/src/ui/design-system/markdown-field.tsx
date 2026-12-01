// codegraph: module design-system
// codegraph: ui block forms/MarkdownField
import { markdown } from '@codemirror/lang-markdown'
import { syntaxTree } from '@codemirror/language'
import { Annotation, EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView, placeholder as hint, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { useEffect, useRef } from 'react'

/** A change made from outside the field, as when another entry is opened:
 *  it is not the person writing, so it is not handed back to them. */
const fromOutside = Annotation.define<boolean>()

const HIDE = Decoration.replace({})
const STYLED: Record<string, Decoration> = {
  Emphasis: Decoration.mark({ class: 'ds-md-em' }),
  StrongEmphasis: Decoration.mark({ class: 'ds-md-strong' }),
  InlineCode: Decoration.mark({ class: 'ds-md-code' }),
  Link: Decoration.mark({ class: 'ds-md-link' }),
}
/** The marks that only say how words look, hidden off the line being written. */
const MARKS = new Set(['EmphasisMark', 'CodeMark', 'LinkMark', 'CodeInfo'])

class Bullet extends WidgetType {
  toDOM(): HTMLElement {
    const dot = document.createElement('span')
    dot.className = 'ds-md-bullet'
    dot.textContent = '•'
    return dot
  }
}
const BULLET = Decoration.replace({ widget: new Bullet() })

/** The words as they read: each mark of Markdown is hidden and its words
 *  styled, except on the lines the cursor is on, where it is written. */
const shownAsRead = (view: EditorView): DecorationSet => {
  const { state } = view
  const writing = new Set<number>()
  if (view.hasFocus)
    for (const r of state.selection.ranges)
      for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) writing.add(n)
  const written = (at: number): boolean => writing.has(state.doc.lineAt(at).number)
  const found: Range<Decoration>[] = []
  for (const { from, to } of view.visibleRanges)
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const name = node.name
        if (STYLED[name]) found.push(STYLED[name].range(node.from, node.to))
        const heading = name.match(/^ATXHeading(\d)$/)
        if (heading) found.push(Decoration.line({ class: `ds-md-h ds-md-h${heading[1]}` }).range(state.doc.lineAt(node.from).from))
        if (name === 'FencedCode')
          for (let n = state.doc.lineAt(node.from).number; n <= state.doc.lineAt(node.to).number; n++)
            found.push(Decoration.line({ class: 'ds-md-pre' }).range(state.doc.line(n).from))
        if (written(node.from)) return
        if (MARKS.has(name) && node.from < node.to) found.push(HIDE.range(node.from, node.to))
        if (name === 'URL' && node.node.parent?.name === 'Link') found.push(HIDE.range(node.from, node.to))
        if (name === 'HeaderMark') found.push(HIDE.range(node.from, Math.min(node.to + 1, state.doc.lineAt(node.from).to)))
        if (name === 'ListMark' && /^[-*+]$/.test(state.doc.sliceString(node.from, node.to))) found.push(BULLET.range(node.from, node.to))
      },
    })
  return Decoration.set(found, true)
}

const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = shownAsRead(view)
    }
    update(u: ViewUpdate): void {
      if (u.docChanged || u.selectionSet || u.viewportChanged || u.focusChanged) this.decorations = shownAsRead(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)

/** Words a person writes in Markdown, shown as they read while they write
 *  them, the way Obsidian's live preview does: bold is bold and a heading is
 *  a heading, and the marks that make them show only on the line the cursor
 *  is on. */
export const MarkdownField = ({
  label,
  value,
  onChange,
  placeholder = '',
  readOnly = false,
}: {
  /** What the field is called, for a screen reader. */
  label: string
  /** The Markdown, as written. */
  value: string
  /** Called with the whole of the words each time the person changes them. */
  onChange: (value: string) => void
  /** Shown when nothing is written. */
  placeholder?: string
  /** Shown as read, and not to be changed: a borrowed term's words. */
  readOnly?: boolean
}) => {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const changed = useRef(onChange)
  changed.current = onChange

  useEffect(() => {
    const made = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          markdown(),
          livePreview,
          EditorView.lineWrapping,
          hint(placeholder),
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
          EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'true', role: 'textbox' }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((t) => t.annotation(fromOutside))) changed.current(u.state.doc.toString())
          }),
        ],
      }),
    })
    view.current = made
    return () => made.destroy()
    // The words are put in once here, and kept in step below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label, placeholder, readOnly])

  // Words changed from outside, such as another entry opened in its place.
  useEffect(() => {
    const now = view.current
    if (now && now.state.doc.toString() !== value)
      now.dispatch({ changes: { from: 0, to: now.state.doc.length, insert: value }, annotations: fromOutside.of(true) })
  }, [value])

  return <div ref={host} className={readOnly ? 'ds-markdown ds-markdown--read' : 'ds-markdown'} />
}
