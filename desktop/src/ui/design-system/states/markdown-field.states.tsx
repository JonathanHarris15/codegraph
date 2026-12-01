// codegraph: states MarkdownField
import { MarkdownField } from '../markdown-field.js'

const nothing = (): undefined => undefined

export const empty = () => <MarkdownField label="What it means" value="" placeholder="Say what one of these is, in a sentence or two." onChange={nothing} />
export const written = () => (
  <MarkdownField
    label="What it means"
    value={'One piece of **clothing**, as the app knows it.\n\n_Piece_ is fine as wording on screen, not in `code` or docs.\n\n- shoes\n- a bag'}
    onChange={nothing}
  />
)
export const readOnly = () => <MarkdownField label="What it means" value="A copy, kept as **its repo** wrote it." readOnly onChange={nothing} />
