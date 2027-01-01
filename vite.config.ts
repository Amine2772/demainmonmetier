import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/')
          ) {
            return 'react-vendor';
          }
          if (
            id.includes('/src/data/jobs-rome-official') ||
            id.includes('\\src\\data\\jobs-rome-official')
          ) {
            return 'jobs-rome';
          }
          if (
            id.includes('/src/data/jobs-part') ||
            id.includes('\\src\\data\\jobs-part') ||
            id.includes('/src/data/official-calibration') ||
            id.includes('\\src\\data\\official-calibration')
          ) {
            return 'jobs-data';
          }
        },
      },
    },
  },
});
