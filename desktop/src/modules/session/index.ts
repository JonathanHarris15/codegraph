// codegraph: module session
// codegraph: front door signIn, signInAgain, signOut, whySignedOut, SignedIn

/** Who is signed in on this computer, from the moment GitHub says who they are
 *  until they sign out: the token kept, the member remembered, the online side
 *  told, and this computer following what changes online. Signing in by token
 *  and by typing a code both end here. */
import { CloudOffline, theCloud } from '../cloud/index.js' // codegraph: wire signs in to the online side
import { forgetToken, problemWithGithub, savedToken, saveToken, whoFully } from '../github/index.js' // codegraph: wire keeps the github token
import { forgetMember, rememberMember, whoIsIn } from '../members/index.js' // codegraph: wire remembers who is signed in
import { startFollowing, stopFollowing } from '../sync/index.js' // codegraph: wire starts and stops keeping in step

export type SignedIn = { ok: boolean; account?: string; problem?: string }

let signedOutBecause = ''

/** Why this computer signed its person out by itself, or '' if it did not. */
export const whySignedOut = (): string => signedOutBecause

/** Signs a person in with a GitHub token, and from then on that is who they
 *  are here. A token GitHub will not take is thrown away rather than kept. */
export const signIn = async (token: string): Promise<SignedIn> => {
  if (!token.trim()) return { ok: false, problem: 'Paste a token first.' }
  saveToken(token)
  signedOutBecause = ''
  try {
    const found = await whoFully(token)
    const member = (await theCloud()?.signIn(token, found)) ?? found
    rememberMember(member)
    await startFollowing(member)
    return { ok: true, account: found.login }
  } catch (refusal) {
    forgetToken()
    return { ok: false, problem: problemWithGithub(refusal) }
  }
}

/** Firebase forgets a sign-in when the app closes; the token GitHub gave is
 *  kept, so whoever was signed in is signed in again. Offline, it tries again
 *  when next needed, and this computer follows what it already has. With no
 *  token this computer can read (gone, or locked by another keystore) there is
 *  nothing to try again with, so when the online side will not let them in
 *  they are signed out and asked again, rather than left half in. */
export const signInAgain = async (): Promise<void> => {
  const me = whoIsIn()
  if (!me) return
  const token = savedToken()
  try {
    await theCloud()?.signIn(token, me)
  } catch (problem) {
    if (!token) return signOut()
    // Out of reach, they stay in and it is tried again. Turned down, as when GitHub
    // no longer knows the token, nothing would go up or come down, so they are
    // asked to sign in again rather than left looking signed in.
    if (!(problem instanceof CloudOffline)) {
      console.error('session: the online side turned the sign-in down', problem)
      await signOut()
      signedOutBecause = 'The online side no longer takes this sign-in. Sign in again; nothing here is lost.'
      return
    }
  }
  // Nothing on screen waits for this, so a failure would go unheard; following
  // starts again on the next sign-in.
  await startFollowing(me).catch((problem) => console.error('session: could not start following', problem))
}

/** Forgets who is signed in. What is on this computer stays, for the same member
 *  to come back to; with no one signed in, the app does not show it. */
export const signOut = async (): Promise<void> => {
  stopFollowing()
  forgetToken()
  forgetMember()
  await theCloud()?.signOut()
}
