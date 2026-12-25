import { defineConfig } from 'vite';

// './' keeps asset paths relative, so the build works under a GitHub Pages subpath.
export default defineConfig({
  base: './',
});
