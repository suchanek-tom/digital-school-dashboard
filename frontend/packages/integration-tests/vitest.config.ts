import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // the failure scenarios wait for real server-side timers
    testTimeout: 40_000,
    hookTimeout: 20_000,
    // test files share the logins of the seeded admins, see login() in src/api.ts
    fileParallelism: false,
  },
})
