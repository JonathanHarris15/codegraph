// codegraph: tooling
import { defineConfig } from 'vitest/config'

/** Filming user stories in the real app (`npm run stories`): slow on purpose,
 *  so a person can follow the film, and one at a time. Never part of `npm test`. */
export default defineConfig({
  test: {
    include: ['tests/stories/**/*.story.ts'],
    testTimeout: 180_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    // As the tests: never the real Firebase project.
    env: { CODEGRAPH_CLOUD: 'off' },
  },
})
