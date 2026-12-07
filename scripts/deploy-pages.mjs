// Publishes LivePlay to GitHub Pages: `npm run deploy`.
//
// 1. Builds the site for /liveplay/, the folder GitHub Pages serves it from
//    (https://paras-gd.github.io/liveplay/), with BASE_PATH (vite.config.js).
// 2. Pushes the built files, and nothing else, to the gh-pages branch, which
//    GitHub Pages is set to serve. The branch holds only the latest build:
//    each deploy replaces it.
//
// The site is live a minute or two later. Commit first, so the published
// site matches a commit.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = '/liveplay/';
const SITE = `https://paras-gd.github.io${BASE}`;

const git = (args, cwd = process.cwd()) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const remote = git(['remote', 'get-url', 'origin']);
const commit = git(['rev-parse', '--short', 'HEAD']);
if (git(['status', '--porcelain'])) {
  console.warn('Note: you have uncommitted changes. They will be published too.');
}

// The MediaPipe runtime (copied from node_modules), then the build itself
execFileSync(process.execPath, ['scripts/copy-mediapipe.mjs'], { stdio: 'inherit' });
process.env.BASE_PATH = BASE;
const { build } = await import('vite');
await build();

const dir = mkdtempSync(join(tmpdir(), 'liveplay-pages-'));
try {
  cpSync('dist', dir, { recursive: true });
  // Serve the files as they are (GitHub Pages would otherwise run Jekyll)
  writeFileSync(join(dir, '.nojekyll'), '');
  git(['init', '-q', '-b', 'gh-pages'], dir);
  git(['add', '-A'], dir);
  git(['commit', '-q', '-m', `Deploy ${commit}`], dir);
  execFileSync('git', ['push', '-q', '-f', remote, 'gh-pages'], { cwd: dir, stdio: 'inherit' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`\nPublished ${commit}. Live in a minute or two at ${SITE}`);
