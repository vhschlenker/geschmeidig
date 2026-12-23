import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergeConfig } from 'vite';
import basisKonfiguration from './vite.config.ts';

export default mergeConfig(basisKonfiguration, {
  cacheDir: mkdtempSync(join(tmpdir(), 'geschmeidig-vite-e2e-')),
});
