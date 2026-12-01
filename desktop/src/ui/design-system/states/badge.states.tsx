// codegraph: states Badge
import { Badge } from '../kit.js'

export const plain = () => <Badge>main</Badge>
export const good = () => <Badge tone="good">up to date</Badge>
export const waiting = () => <Badge tone="waiting">needs setup</Badge>
export const problem = () => <Badge tone="problem">cannot read it</Badge>
