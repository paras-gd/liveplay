// Copies MediaPipe's WebAssembly runtime from node_modules into public/,
// so the app serves it itself. This keeps the runtime version identical to
// the JavaScript package version and avoids depending on a CDN.
// Runs automatically before `npm run dev` and `npm run build`.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const target = join(root, 'public', 'mediapipe');
// The plain runtime for the page, and the module build for the tracking worker
const files = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];

mkdirSync(target, { recursive: true });
for (const file of files) cpSync(join(source, file), join(target, file));
console.log('MediaPipe runtime copied to public/mediapipe');
