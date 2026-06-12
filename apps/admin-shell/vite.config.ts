import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, normalizePath, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import federation from '@originjs/vite-plugin-federation';
import { visualizer } from 'rollup-plugin-visualizer';

const ordersRemoteEntryFile = normalizePath(
  fileURLToPath(new URL('../mfe-orders/dist/assets/remoteEntry.js', import.meta.url)),
);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode === 'analyze' ? 'production' : mode, process.cwd(), '');
  const ordersRemoteUrl = env.MFE_ORDERS_URL || 'http://localhost:4174/assets/remoteEntry.js';
  const ordersRemoteVersion = mode === 'development' ? String(Date.now()) : env.MFE_ORDERS_VERSION;

  return {
    plugins: [
      react(),
      federation({
        name: 'admin_shell',
        remotes: {
          mfe_orders: appendVersion(ordersRemoteUrl, ordersRemoteVersion),
        },
        shared: ['react', 'react-dom', 'antd'],
      }),
      mode === 'analyze' &&
        visualizer({
          open: true,
          filename: 'dist/stats.html',
          gzipSize: true,
          brotliSize: true,
        }),
      reloadOnOrdersRemoteEntryChange(),
    ],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      strictPort: true,
    },
    build: {
      target: 'esnext',
      minify: true,
    },
  };
});

function appendVersion(url: string, version?: string) {
  if (!version) return url;
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}`;
}

function reloadOnOrdersRemoteEntryChange(): Plugin {
  let reloadTimer: ReturnType<typeof setTimeout> | undefined;

  return {
    name: 'hastore:reload-on-orders-remote-entry-change',
    apply: 'serve',
    configureServer(server) {
      const scheduleReload = (file: string) => {
        if (normalizePath(file) !== ordersRemoteEntryFile) return;

        if (reloadTimer) clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => {
          server.ws.send({ type: 'full-reload', path: '*' });
        }, 300);
      };

      server.watcher.add(ordersRemoteEntryFile);
      server.watcher.on('add', scheduleReload);
      server.watcher.on('change', scheduleReload);
      server.httpServer?.once('close', () => {
        if (reloadTimer) clearTimeout(reloadTimer);
      });
    },
  };
}
