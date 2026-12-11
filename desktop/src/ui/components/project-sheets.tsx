// codegraph: page projects
import { useEffect, useState } from 'react'
import type { ProjectView } from '../../features/list-projects.js'
import type { RepoAccounts } from '../../features/list-repo-accounts.js' // codegraph: wire offers the places it returns
import { Button, Choices, Field, Sheet, Waiting, type Choice } from '../design-system/kit.js'

type Account = RepoAccounts['accounts'][number]

/** What one place a repo could go says under its name. */
const choiceOf = (account: Account, askUrl: string): Choice => ({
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
    'Only its owners can make repos here.'
  ) : (
    `Everyone in ${account.login} you add can see it.`
  ),
})

/** Makes a project, and its project repo: on GitHub in the place picked when
 *  the person is signed in, otherwise on this computer only (ADRs 0049, 0051).
 *  GitHub's refusal shows here, and nothing is made. */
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
  const [places, setPlaces] = useState<RepoAccounts | null>(null)
  const [place, setPlace] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.codegraph.listRepoAccounts().then((found) => {
      setPlaces(found)
      setPlace(found.accounts.find((a) => a.mayMakeRepos)?.login ?? '')
    })
  }, [])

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

  const account = places?.accounts.find((a) => a.login === place)
  const onGithub = Boolean(account)
  const ready = Boolean(name.trim()) && (!onGithub || Boolean(repoName.trim())) && places !== null

  const make = async (): Promise<void> => {
    if (!ready || busy) return
    setBusy(true)
    setProblem('')
    const where = account ? { ...(account.organisation ? { organisation: account.login } : {}), repoName: repoName.trim() } : undefined
    const made = await window.codegraph.createProject(name, '', where)
    setBusy(false)
    if (!made.id) return setProblem(made.problem ?? 'That did not work. Try again.')
    onMade(made.problem ?? '')
    onClose()
  }

  return (
    <Sheet title="New project" onClose={onClose}>
      <Field label="What is it called?" value={name} placeholder="Mosaic Manager" focus onChange={setName} onEnter={() => void make()} />
      {places === null ? (
        <Waiting what="Asking GitHub where its repo can go…" />
      ) : onGithub ? (
        <>
          <Choices
            label="Where its repo goes"
            value={place}
            choices={places.accounts.map((a) => choiceOf(a, places.askUrl))}
            onChange={setPlace}
          />
          <Field
            label="Repo name"
            value={repoName}
            mono
            onChange={(typed) => {
              setNamed(true)
              setRepoName(typed)
            }}
            onEnter={() => void make()}
          />
          <div className="ds-hint">
            A private repo, <span className="ds-mono">{`${place}/${repoName.trim() || '…'}`}</span>. It holds the project’s sketches and notes, not its code.
          </div>
        </>
      ) : (
        <div className="new-project-here">
          <div>
            {places.problem
              ? `${places.problem} It’ll be on this computer only for now.`
              : places.signedIn
                ? 'You can’t make repos anywhere on GitHub, so it’ll be on this computer only.'
                : 'It’ll be on this computer only. Sign in with GitHub to give it a repo there, so others can join it.'}
          </div>
          {places.signedIn ? null : (
            <div>
              <Button onClick={onSignIn}>Sign in with GitHub</Button>
            </div>
          )}
        </div>
      )}
      {problem ? (
        <div className="ds-hint new-project-problem" role="alert">
          {problem}
        </div>
      ) : null}
      <div className="ds-sheet-actions">
        <Button look="bare" onClick={onClose}>
          Cancel
        </Button>
        <Button look="loud" disabled={!ready || busy} onClick={() => void make()}>
          {onGithub || places === null ? 'Make it' : 'Make it here'}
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
