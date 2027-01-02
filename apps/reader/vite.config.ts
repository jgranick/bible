import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
/** What tools/export.py writes. It is generated and git-ignored, so the app reads it in place. */
const data = resolve(here, '../../build/app');

const TYPES: Readonly<Record<string, string>> = { '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };

/** Serves build/app/ at /data/ while developing, and copies it beside the app when building. */
function compiledData(): Plugin {
  let out = '';
  return {
    name: 'bible-compiled-data',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/data', (request, response, next) => {
        const path = normalize(join(data, decodeURIComponent((request.url ?? '').split('?')[0] ?? '')));
        if (!path.startsWith(data) || !existsSync(path) || !statSync(path).isFile()) return next();
        response.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
        createReadStream(path).pipe(response);
      });
    },
    closeBundle() {
      if (!existsSync(data)) {
        this.warn('build/app/ is missing: run "npm run data" first. The app was built without the text.');
        return;
      }
      cpSync(data, join(out, 'data'), { recursive: true });
    },
  };
}

export default defineConfig({
  // Relative paths, so the same build opens from a web server, a Tauri bundle or a Capacitor app.
  base: './',
  plugins: [compiledData()],
  // Sent with every data request, so a new build never reads an older build's cached files.
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  build: { target: 'es2022' },
  // The desktop shell's build folder and the built app hold tens of thousands of files that no
  // page is made from: watching them runs the system out of file watchers.
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/src-tauri/**', '**/dist/**', '**/android/**', '**/ios/**'] } },
  clearScreen: false,
});
