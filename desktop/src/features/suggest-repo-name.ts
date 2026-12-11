// codegraph: feature suggest-repo-name uses projects
import { repoNameFor, shortNameFor } from '../modules/projects/index.js' // codegraph: wire names a project's repo from the short name it would get

/** The repo name the new-project sheet starts with for a project of this name,
 *  for the person to change if they like: the short name the project will
 *  really get, numbered if its name is taken, and `-project`. */
export const suggestRepoName = async (name: string): Promise<string> => (name.trim() ? repoNameFor(shortNameFor(name)) : '')
