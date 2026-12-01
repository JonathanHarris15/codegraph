// codegraph: states Card
import { Card } from '../kit.js'

export const plain = () => (
  <Card>
    <h3 className="ds-card-name">Notes app</h3>
    <div className="ds-sub">Two codebases, both up to date.</div>
  </Card>
)
export const quiet = () => (
  <Card quiet>
    <h3 className="ds-label">Edit history</h3>
    <div className="ds-sub">No edits yet.</div>
  </Card>
)
