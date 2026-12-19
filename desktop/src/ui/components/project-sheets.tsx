// codegraph: page projects
import { useEffect, useState } from 'react'
import type { ProjectView } from '../../features/list-projects.js'
import type { RepoAccounts } from '../../features/list-repo-accounts.js' // codegraph: wire offers the repo accounts it returns
import { Button, Choices, Field, Problem, Sheet, Waiting, type Choice } from '../design-system/kit.js'

type Account = RepoAccounts['accounts'][number]

/** What one repo account says under its name in the list. */
const choiceFor = (account: Account, askUrl: string): Choice => ({
  value: account.login,
  tag: account.organisation ? 'organisation' : 'you',
  off: !account.mayMakeRepos,
  says: !account.organisation ? (
    'Your own account.'
  ) : !account.approved ? (
    <>
      Not approved for codegraph.{' '}
      <a href={askUrl} target="_blank" rel="noreferrer">
        Ask for it
      </a>
    </>
  ) : !account.mayMakeRepos ? (
    'Members can’t make repos here.'
  ) : (
    `Everyone in ${account.login} you add can see it.`
  ),
})

const NOT_ASKED = 'Codegraph could not ask GitHub where its repo can go.'

/** Asks GitHub which repo accounts could take a project's repo, and keeps the
 *  one picked: at first, the first that can take one, so an organisation when
 *  the person has one. `account` is the one picked, when it can take a repo. */
const useRepoAccounts = () => {
  const [found, setFound] = useState<RepoAccounts | null>(null)
  const [login, setLogin] = useState('')
  const [asks, setAsks] = useState(0)

  useEffect(() => {
    let current = true
    setFound(null)
    window.codegraph
      .listRepoAccounts()
      .catch((): RepoAccounts => ({ signedIn: true, accounts: [], askUrl: '', problem: NOT_ASKED }))
      .then((answer) => {
        if (!current) return
        setFound(answer)
        setLogin(answer.accounts.find((a) => a.mayMakeRepos)?.login ?? '')
      })
    return () => {
      current = false
    }
  }, [asks])

  return { found, login, setLogin, account: found?.accounts.find((a) => a.login === login && a.mayMakeRepos), askAgain: () => setAsks((n) => n + 1) }
}

/** Makes a project, and its project repo: on GitHub in the repo account picked
 *  when the person is signed in, otherwise on this computer only (ADRs 0049,
 *  0051). GitHub's refusal shows here, and nothing is made. */
export const NewProjectSheet = ({
  onClose,
  onMade,
  onSignIn,
}: {
  onClose: () => void
  /** The project was made; a problem says what is left to do, like a push that failed. */
  onMade: (problem: string) => void
  onSignIn: () => void
}) => {
  const [name, setName] = useState('')
  const [repoName, setRepoName] = useState('')
  const [named, setNamed] = useState(false)
  const { found, login, setLogin, account, askAgain } = useRepoAccounts()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (named) return
    let current = true
    void window.codegraph.suggestRepoName(name).then((suggested) => {
      if (current) setRepoName(suggested)
    })
    return () => {
      current = false
    }
  }, [name, named])

  const ready = Boolean(name.trim()) && found !== null && (!account || Boolean(repoName.trim()))
  /** Hands a change on, and clears GitHub's last refusal, which may no longer hold. */
  const changed =
    (set: (value: string) => void) =>
    (value: string): void => {
      setProblem('')
      set(value)
    }

  const make = async (): Promise<void> => {
    if (!ready || busy) return
    setBusy(true)
    setProblem('')
    try {
      // The suggestion may lag a name typed fast, so it is asked for once more.
      const repo = named ? repoName.trim() : await window.codegraph.suggestRepoName(name)
      const where = account ? { ...(account.organisation ? { organisation: account.login } : {}), repoName: repo } : undefined
      const made = await window.codegraph.createProject(name, '', where)
      if (!made.id) return setProblem(made.problem ?? 'That did not work. Try again.')
      onMade(made.problem ?? '')
      onClose()
    } catch {
      setProblem('That did not work. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const why = !found
    ? ''
    : !found.signedIn
      ? 'It’ll be on this computer only. Sign in with GitHub to give it a repo there, so others can join it.'
      : found.problem
        ? ''
        : 'You can’t make repos in any of these, so it’ll be on this computer only.'

  return (
    <Sheet title="New project" onClose={onClose}>
      <Field label="What is it called?" value={name} placeholder="Mosaic Manager" focus onChange={changed(setName)} onEnter={() => void make()} />
      {found === null ? <Waiting what="Asking GitHub where its repo can go…" /> : null}
      {found?.problem ? (
        <Problem onRetry={askAgain}>{`${found.problem} Try again, or make it on this computer only for now.`}</Problem>
      ) : null}
      {found && found.accounts.length > 0 ? (
        <Choices label="Where its repo goes" value={login} choices={found.accounts.map((a) => choiceFor(a, found.askUrl))} onChange={changed(setLogin)} />
      ) : null}
      {account ? (
        <>
          <Field
            label="Repo name"
            value={repoName}
            mono
            onChange={changed((typed) => {
              setNamed(true)
              setRepoName(typed)
            })}
            onEnter={() => void make()}
          />
          {problem ? null : (
            <div className="ds-hint">
              A private repo, <span className="ds-mono">{`${account.login}/${repoName.trim() || '…'}`}</span>. It holds the project’s sketches and notes, not
              its code.
            </div>
          )}
        </>
      ) : why ? (
        <div className="new-project-here">
          <div>{why}</div>
          {found?.signedIn ? null : (
            <div>
              <Button onClick={onSignIn}>Sign in with GitHub</Button>
            </div>
          )}
        </div>
      ) : null}
      {problem ? <Problem>{problem}</Problem> : null}
      <div className="ds-sheet-actions">
        <Button look="bare" onClick={onClose}>
          Cancel
        </Button>
        <Button look="loud" disabled={!ready || busy} onClick={() => void make()}>
          {!account && found !== null ? 'Make it here' : 'Make it'}
        </Button>
      </div>
    </Sheet>
  )
}

/** Puts a project that is on this computer only online (ADR 0051): the person
 *  picks the repo account its project repo goes in, as when making a project
 *  signed in. `onPut` does it and hands back GitHub's refusal to show here, or
 *  '' once there is nothing more to ask. */
export const PutOnlineSheet = ({
  project,
  onClose,
  onPut,
}: {
  project: ProjectView
  onClose: () => void
  onPut: (where: { organisation?: string; repoName: string }) => Promise<string>
}) => {
  const { found, login, setLogin, account, askAgain } = useRepoAccounts()
  const [repoName, setRepoName] = useState(project.github.repoName)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  const put = async (): Promise<void> => {
    if (!account || !repoName.trim() || busy) return
    setBusy(true)
    setProblem('')
    try {
      const refusal = await onPut({ ...(account.organisation ? { organisation: account.login } : {}), repoName: repoName.trim() })
      if (refusal) setProblem(refusal)
      else onClose()
    } catch {
      setProblem('That did not work. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={`Put ${project.name} online`} onClose={onClose}>
      <div className="ds-hint">It is on this computer only. Online, it has a repo of its own on GitHub, so others can join it.</div>
      {found === null ? <Waiting what="Asking GitHub where its repo can go…" /> : null}
      {found?.problem ? <Problem onRetry={askAgain}>{found.problem}</Problem> : null}
      {found && found.accounts.length > 0 ? (
        <Choices
          label="Where its repo goes"
          value={login}
          choices={found.accounts.map((a) => choiceFor(a, found.askUrl))}
          onChange={(picked) => {
            setProblem('')
            setLogin(picked)
          }}
        />
      ) : null}
      {account ? (
        <>
          <Field
            label="Repo name"
            value={repoName}
            mono
            onChange={(typed) => {
              setProblem('')
              setRepoName(typed)
            }}
            onEnter={() => void put()}
          />
          {problem ? null : (
            <div className="ds-hint">
              A private repo, <span className="ds-mono">{`${account.login}/${repoName.trim() || '…'}`}</span>. Everything the project has so far goes with it.
            </div>
          )}
        </>
      ) : null}
      {problem ? <Problem>{problem}</Problem> : null}
      <div className="ds-sheet-actions">
        <Button look="bare" onClick={onClose}>
          Cancel
        </Button>
        <Button look="loud" disabled={!account || !repoName.trim() || busy} onClick={() => void put()}>
          {busy ? 'Putting it online…' : 'Put online'}
        </Button>
      </div>
    </Sheet>
  )
}

/** Gives a project a new name. Its short name, which repos name it by, stays. */
export const RenameProjectSheet = ({ project, onClose, onDone }: { project: ProjectView; onClose: () => void; onDone: () => void }) => {
  const [name, setName] = useState(project.name)
  const [problem, setProblem] = useState('')
  const save = async (): Promise<void> => {
    if (!name.trim() || name.trim() === project.name) return onClose()
    const done = await window.codegraph.renameProject(project.id, name)
    if (!done.ok) return setProblem(done.problem ?? '')
    onDone()
    onClose()
  }
  return (
    <Sheet title={`Rename ${project.name}`} onClose={onClose}>
      <Field label="Name" value={name} focus onChange={setName} onEnter={() => void save()} />
      <div className="ds-hint">
        Repos still call it <span className="ds-mono">{project.shortName}</span>, so none of them has to change.
      </div>
      {problem ? (
        <div className="ds-hint" role="alert">
          {problem}
        </div>
      ) : null}
      <div className="ds-sheet-actions">
        <Button look="bare" onClick={onClose}>
          Cancel
        </Button>
        <Button look="loud" disabled={!name.trim()} onClick={() => void save()}>
          Rename
        </Button>
      </div>
    </Sheet>
  )
}

/** Asks before a project goes, and makes the person type its name, so it never
 *  goes by a slip. */
export const DeleteProjectSheet = ({ project, onClose, onDone }: { project: ProjectView; onClose: () => void; onDone: () => void }) => {
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const sure = typed.trim() === project.name.trim()
  const others = project.members.length - 1
  const remove = async (): Promise<void> => {
    if (!sure || busy) return
    setBusy(true)
    const done = await window.codegraph.deleteProject(project.id)
    setBusy(false)
    if (!done.ok) return setProblem(done.problem ?? '')
    onDone()
    onClose()
  }
  return (
    <Sheet title={`Delete ${project.name}?`} onClose={onClose}>
      <div className="ds-hint">
        {project.online
          ? `This deletes it for everyone${others > 0 ? `, including the ${others === 1 ? 'other person' : `${others} other people`} on it` : ''}: its sketches, notes, layouts and history. It cannot be undone.`
          : 'This deletes it from this computer: its sketches, notes and layouts. It cannot be undone.'}{' '}
        Its repos are not touched.
      </div>
      <Field label={`Type ${project.name} to confirm`} value={typed} placeholder={project.name} focus onChange={setTyped} onEnter={() => void remove()} />
      {problem ? (
        <div className="ds-hint" role="alert">
          {problem}
        </div>
      ) : null}
      <div className="ds-sheet-actions">
        <Button look="bare" onClick={onClose}>
          Cancel
        </Button>
        <Button look="danger" disabled={!sure || busy} onClick={() => void remove()}>
          Delete the project
        </Button>
      </div>
    </Sheet>
  )
}

/** Asks before a repo comes off a project. On a project online it goes for
 *  everyone on it; the repo's folder and code stay as they are. */
export const UnlinkRepoSheet = ({
  project,
  systemId,
  onClose,
  onDone,
}: {
  project: ProjectView
  systemId: string
  onClose: () => void
  onDone: () => void
}) => {
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const system = project.systems.find((s) => s.id === systemId)
  const others = project.members.length - 1
  const remove = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    const done = await window.codegraph.unlinkSoftwareSystem(project.id, systemId)
    setBusy(false)
    if (!done.ok) return setProblem(done.problem ?? '')
    onDone()
    onClose()
  }
  return (
    <Sheet title={`Take ${system?.name ?? 'this repo'} off ${project.name}?`} onClose={onClose}>
      <div className="ds-hint">
        {project.online && others > 0
          ? `It goes from the project for everyone on it, including the ${others === 1 ? 'other person' : `${others} other people`}.`
          : 'It goes from the project.'}{' '}
        Its folder and its code are not touched, and linking it again puts it back.
        {system?.path ? ' To unlink only this computer’s folder, use Unlink this folder instead.' : ''}
      </div>
      {problem ? (
        <div className="ds-hint" role="alert">
          {problem}
        </div>
      ) : null}
      <div className="ds-sheet-actions">
        <Button look="bare" onClick={onClose}>
          Cancel
        </Button>
        <Button look="danger" disabled={busy} onClick={() => void remove()}>
          Take it off
        </Button>
      </div>
    </Sheet>
  )
}
