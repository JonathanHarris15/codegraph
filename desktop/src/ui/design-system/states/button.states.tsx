// codegraph: states Button
import { Button } from '../kit.js'

export const normal = () => <Button onClick={() => undefined}>Rename</Button>
export const loud = () => (
  <Button look="loud" onClick={() => undefined}>
    Make it
  </Button>
)
export const bare = () => (
  <Button look="bare" onClick={() => undefined}>
    Cancel
  </Button>
)
export const danger = () => (
  <Button look="danger" onClick={() => undefined}>
    Delete project
  </Button>
)
export const disabled = () => (
  <Button look="loud" disabled onClick={() => undefined}>
    Make it
  </Button>
)
