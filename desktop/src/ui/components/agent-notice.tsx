// codegraph: module agent-notice
// codegraph: front door AgentConnection, AgentNotice, CleanUpActs, said, useCleanUp
import { useState } from 'react'
import { Button } from '../design-system/kit.js' // codegraph: wire draws its button

/** How Claude Code stands with codegraph, as the app reads it. */
export type AgentConnection = Awaited<ReturnType<Window['codegraph']['connectAgent']>>
type CleanedUp = Awaited<ReturnType<Window['codegraph']['cleanUpAgent']>>

/** What bringing the agent up to date asks of the app. */
export type CleanUpActs = Pick<Window['codegraph'], 'cleanUpAgent' | 'connectAgent'>

/** What the one button does, said for what is behind: installing the skills,
 *  updating them, or clearing out an older codegraph. */
const buttonFor = (behind: string[]): string =>
  behind.every((b) => b.includes('not installed'))
    ? 'Install'
    : behind.every((b) => b.includes('older than this app'))
      ? 'Update'
      : 'Clean up'

const titleFor = (behind: string[]): string =>
  behind.every((b) => b.includes('not installed')) ? "Your agent doesn't have codegraph's skills" : 'Your agent has an older codegraph'

/** Brings the agent up to date through the app, then reads how it stands. */
export const useCleanUp = (onChanged: (connection: AgentConnection) => void, act: CleanUpActs) => {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<CleanedUp | null>(null)
  const cleanUp = async (): Promise<void> => {
    setBusy(true)
    try {
      setResult(await act.cleanUpAgent())
      onChanged(await act.connectAgent())
    } finally {
      setBusy(false)
    }
  }
  return { busy, result, cleanUp, forget: () => setResult(null) }
}

/** The behind list as a sentence: "a, b and c". */
export const said = (behind: string[]): string =>
  behind.length < 2 ? (behind[0] ?? '') : `${behind.slice(0, -1).join(', ')} and ${behind[behind.length - 1]}`

/** The person's word, kept until the window closes, so the notice does not
 *  come back on every visit to the projects page. */
const SAID_NOT_NOW = 'codegraph.agent.not-now'
const notNowTo = (): string => {
  try {
    return window.sessionStorage.getItem(SAID_NOT_NOW) ?? ''
  } catch {
    return ''
  }
}

/** A note in the corner of the projects page when Claude Code has an older
 *  codegraph than this app, or none, with the one click that brings it up to
 *  date (ADR 0039). Where the app cannot run Claude Code's command, it opens
 *  the Your agent window, which has the commands to run by hand. */
export const AgentNotice = ({
  connection,
  onChanged,
  onShowMe,
  act,
}: {
  connection: AgentConnection | null
  onChanged: (connection: AgentConnection) => void
  onShowMe: () => void
  act: CleanUpActs
}) => {
  const { busy, result, cleanUp, forget } = useCleanUp(onChanged, act)
  const [hidden, setHidden] = useState(notNowTo)
  const behind = connection?.behind ?? []
  const notNow = (): void => {
    const what = behind.join('|')
    setHidden(what)
    try {
      window.sessionStorage.setItem(SAID_NOT_NOW, what)
    } catch {
      // Remembered for this page only, then.
    }
  }

  if (result && !result.problem)
    return (
      <aside className="update-notice" role="status" aria-label="Your agent is up to date">
        <div className="update-notice-words">
          <strong>Your agent is up to date</strong>
          <span>Start a new Claude Code session to use it.</span>
        </div>
        <div className="update-notice-actions">
          <Button look="bare" onClick={forget}>
            OK
          </Button>
        </div>
      </aside>
    )
  if (result?.problem)
    return (
      <aside className="update-notice" role="status" aria-label="Your agent is not up to date yet">
        <div className="update-notice-words">
          <strong>Not done yet</strong>
          <span>{result.problem}</span>
        </div>
        <div className="update-notice-actions">
          <Button look="bare" onClick={forget}>
            Not now
          </Button>
          <Button look="loud" onClick={onShowMe}>
            Show me how
          </Button>
        </div>
      </aside>
    )
  if (behind.length === 0 || hidden === behind.join('|')) return null
  const title = titleFor(behind)
  return (
    <aside className="update-notice" role="status" aria-label={title}>
      <div className="update-notice-words">
        <strong>{title}</strong>
        <span>{said(behind).replace(/^./, (c) => c.toUpperCase())}.</span>
      </div>
      <div className="update-notice-actions">
        <Button look="bare" onClick={notNow}>
          Not now
        </Button>
        {connection?.canCleanUp ? (
          <Button look="loud" onClick={() => void cleanUp()} disabled={busy}>
            {busy ? 'Working…' : buttonFor(behind)}
          </Button>
        ) : (
          <Button look="loud" onClick={onShowMe}>
            Show me how
          </Button>
        )}
      </div>
    </aside>
  )
}
