// codegraph: feature suggest-repo-name uses projects
import { repoNameFor } from '../modules/projects/index.js' // codegraph: wire names a project's repo from its name

/** The repo name the new-project sheet starts with for a project of this name,
 *  for the person to change if they like. */
export const suggestRepoName = async (name: string): Promise<string> => (name.trim() ? repoNameFor(name) : '')
