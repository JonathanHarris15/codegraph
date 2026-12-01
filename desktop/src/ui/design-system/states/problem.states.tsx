// codegraph: states Problem
import { Problem } from '../kit.js'

export const withRetry = () => <Problem onRetry={() => undefined}>GitHub did not answer.</Problem>
export const withoutRetry = () => <Problem>This folder is not a git repo.</Problem>
