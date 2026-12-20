import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// Environment variables are read from the repo root (.env shared with the server).
// Client-visible variables must be prefixed with VITE_ (see .env.example).
// CLIENT_PORT and PORT (the API) are configurable so the app can run beside other local projects.
export default defineConfig(({ command, mode }) => {
  // A NODE_ENV=development line in .env must not put React's slow development build into `npm run build`.
  if (command === 'build') process.env.VITE_USER_NODE_ENV = 'production';
  const env = loadEnv(mode, '..', '');
  const api = `http://localhost:${Number(env.PORT) || 5000}`;
  return {
    plugins: [react()],
    envDir: '..',
    resolve: {
      alias: {
        '@core': fileURLToPath(new URL('./src/core', import.meta.url)),
      },
    },
    server: {
      port: Number(env.CLIENT_PORT) || 5173,
      strictPort: true,
      proxy: {
        '/api': { target: api, changeOrigin: true },
        '/uploads': { target: api, changeOrigin: true },
      },
    },
    test: {
      environment: 'jsdom',
      // Tests must not depend on the developer's .env (e.g. VITE_DEV_FAKE_AUTH=true would skip the session check).
      env: { VITE_DEV_FAKE_AUTH: 'false', VITE_DEV_FAKE_ROLE: 'student', VITE_API_URL: '' },
      globals: true,
      setupFiles: ['./src/test/setup.js'],
      css: { modules: { classNameStrategy: 'non-scoped' } },
    },
  };
});
