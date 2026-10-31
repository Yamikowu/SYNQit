import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'PRACTICE_');
  return {
    plugins: [react()],
    server: env.PRACTICE_API_PROXY_TARGET ? {
      proxy: { '/api': { target: env.PRACTICE_API_PROXY_TARGET, changeOrigin: true } },
    } : undefined,
  };
});
