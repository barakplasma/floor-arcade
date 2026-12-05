import { defineConfig } from 'vitest/config';
import { sentryVitePlugin } from '@sentry/vite-plugin';

const upload = !!process.env.SENTRY_AUTH_TOKEN; // without a token the build is unchanged

// test.dir keeps vitest out of .claude/worktrees, where agents keep unfinished copies of the repo
export default defineConfig({
  base: './',
  test: { dir: 'src' },
  define: { __RELEASE__: JSON.stringify(process.env.GITHUB_SHA ?? 'dev') },
  build: { sourcemap: upload ? 'hidden' : false },
  plugins: upload ? [sentryVitePlugin({
    url: process.env.SENTRY_URL, org: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT,
    release: { name: process.env.GITHUB_SHA }, telemetry: false,
    sourcemaps: { filesToDeleteAfterUpload: ['dist/**/*.map'] },
  })] : [],
});
