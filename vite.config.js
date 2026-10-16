import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Third-party code goes into a few stable chunks so the browser caches them across app updates.
// The mind map (React Flow + d3) is a lazy import, so its chunk loads only when a mind map opens.
const VENDOR_CHUNKS = [
  ['react', /node_modules\/(react|react-dom|scheduler)\//],
  ['motion', /node_modules\/(motion|motion-dom|motion-utils|framer-motion)\//],
  ['icons', /node_modules\/@phosphor-icons\//],
  ['mindmap', /node_modules\/(@xyflow|d3-[^/]+|classcat|zustand)\//],
];

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          for (const [name, pattern] of VENDOR_CHUNKS) if (pattern.test(id)) return name;
          return 'vendor';
        },
      },
    },
  },
});
