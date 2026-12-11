// codegraph: feature list-repo-accounts uses github, machine
import { approvalPageFor, listRepoAccounts as accountsOnGithub, problemWithGithub, savedToken, type RepoAccount } from '../modules/github/index.js' // codegraph: wire lists where the person may make a repo
import { githubClientId } from '../modules/machine/index.js' // codegraph: wire names the GitHub app an organisation is asked to approve

export type RepoAccounts = {
  signedIn: boolean
  /** Organisations first, then the person's own account. */
  accounts: RepoAccount[]
  /** Where a member asks an organisation's admins to approve codegraph. */
  askUrl: string
  problem?: string
}

/** The repo accounts the new-project sheet may offer to put a project's repo
 *  in. Signed out, it offers none, and the project is made here only (ADR 0051). */
export const listRepoAccounts = async (): Promise<RepoAccounts> => {
  const askUrl = approvalPageFor(githubClientId())
  const token = savedToken()
  if (!token) return { signedIn: false, accounts: [], askUrl }
  try {
    return { signedIn: true, accounts: await accountsOnGithub(token), askUrl }
  } catch (refusal) {
    return { signedIn: true, accounts: [], askUrl, problem: problemWithGithub(refusal) }
  }
}
