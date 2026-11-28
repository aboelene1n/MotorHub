import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const target = env.VITE_API_URL?.startsWith('http')
    ? new URL(env.VITE_API_URL).origin
    : 'http://localhost:5000';
  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      include: ['src/**/*.test.{js,jsx}'],
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target }, '/api-docs': { target }, '/uploads': { target } },
    },
    preview: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target }, '/api-docs': { target }, '/uploads': { target } },
    },
  };
});
