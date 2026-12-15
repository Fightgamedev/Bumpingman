import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');
const distDir = path.join(repoRoot, 'dist');
const appDir = path.join(desktopDir, 'app');

const REQUIRED_MODELS = [
  'bumping_man.glb',
  'npc_salaryman.glb',
  'npc_tourist.glb',
  'npc_headphone_guy.glb',
  'npc_ramen_customer.glb',
];

console.log('[desktop] Building web bundle (dist/)...');
execSync('npm run build', { cwd: repoRoot, stdio: 'inherit' });

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('Missing dist/index.html after Vite build.');
}

fs.rmSync(appDir, { recursive: true, force: true });
fs.cpSync(distDir, appDir, { recursive: true, force: true });

// Ensure reference stills and duplicate source asset folders never ship in desktop installers.
const unusedAiStudio = path.join(appDir, 'assets', 'aistudio');
if (fs.existsSync(unusedAiStudio)) {
  fs.rmSync(unusedAiStudio, { recursive: true, force: true });
}
const duplicateSrcAssets = path.join(appDir, 'src');
if (fs.existsSync(duplicateSrcAssets)) {
  fs.rmSync(duplicateSrcAssets, { recursive: true, force: true });
}

for (const model of REQUIRED_MODELS) {
  const modelPath = path.join(appDir, 'assets', 'models', model);
  if (!fs.existsSync(modelPath)) {
    throw new Error(`Missing required 3D model in desktop/app: ${model}`);
  }
}

console.log('[desktop] Synced dist/ -> desktop/app/ with all 5 GLB models verified.');
