import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '.claude/**'], // other copies of the project
    testTimeout: 30_000, // some replay whole games, which takes a busy computer more than the usual 5 seconds
  },
});
