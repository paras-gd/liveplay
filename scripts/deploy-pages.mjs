// Publishes LivePlay to GitHub Pages.
//
//   npm run deploy           the live site, https://paras-gd.github.io/liveplay/
//   npm run deploy:preview   a test copy at .../liveplay/next/, for trying a
//                            change on a phone before it goes live (phones
//                            only allow the camera on https sites). The live
//                            site is left as it is.
//
// 1. Builds the site for the folder Pages serves it from (BASE_PATH, used by
//    vite.config.js).
// 2. Pushes the built files, and nothing else, to the gh-pages branch, which
//    GitHub Pages serves. A live deploy replaces the whole branch (removing
//    any test copy); a preview only replaces next/.
//
// It's online a minute or two later. Commit first, so what's published
// matches a commit.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const preview = process.argv.includes('--preview');
const BASE = preview ? '/liveplay/next/' : '/liveplay/';
const SITE = `https://paras-gd.github.io${BASE}`;

const git = (args, cwd = process.cwd()) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const push = (args, cwd) => execFileSync('git', ['push', '-q', ...args], { cwd, stdio: 'inherit' });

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
  if (preview) {
    // Start from what's online, and swap in the new next/
    git(['clone', '-q', '--depth', '1', '--branch', 'gh-pages', remote, dir]);
    rmSync(join(dir, 'next'), { recursive: true, force: true });
    cpSync('dist', join(dir, 'next'), { recursive: true });
    git(['add', '-A'], dir);
    git(['commit', '-q', '-m', `Preview ${commit}`], dir);
    push(['origin', 'gh-pages'], dir);
  } else {
    cpSync('dist', dir, { recursive: true });
    // Serve the files as they are (GitHub Pages would otherwise run Jekyll)
    writeFileSync(join(dir, '.nojekyll'), '');
    git(['init', '-q', '-b', 'gh-pages'], dir);
    git(['add', '-A'], dir);
    git(['commit', '-q', '-m', `Deploy ${commit}`], dir);
    push(['-f', remote, 'gh-pages'], dir);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`\nPublished ${commit}. Online in a minute or two at ${SITE}`);
