// codegraph: states Tool
import { Hand } from 'lucide-react'
import { Tool } from '../kit.js'

export const off = () => (
  <Tool name="Pan" on={false} hint="Drag the board (H)" onPick={() => undefined}>
    <Hand size={16} aria-hidden="true" />
  </Tool>
)
export const on = () => (
  <Tool name="Pan" on hint="Drag the board (H)" onPick={() => undefined}>
    <Hand size={16} aria-hidden="true" />
  </Tool>
)
export const open = () => (
  <Tool name="Pan" on={false} open hint="Drag the board (H)" onPick={() => undefined}>
    <Hand size={16} aria-hidden="true" />
  </Tool>
)
export const disabled = () => (
  <Tool name="Pan" on={false} disabled hint="Drag the board (H)" onPick={() => undefined}>
    <Hand size={16} aria-hidden="true" />
  </Tool>
)
