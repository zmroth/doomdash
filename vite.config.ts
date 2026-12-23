import { defineConfig } from 'vite'

export default defineConfig({
  // Relative paths, so the build also works from a subfolder such as GitHub Pages
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true
  }
})
