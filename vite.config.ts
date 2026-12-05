import { defineConfig } from 'vitest/config';

// test.dir keeps vitest out of .claude/worktrees, where agents keep unfinished copies of the repo
export default defineConfig({ base: './', test: { dir: 'src' } });
