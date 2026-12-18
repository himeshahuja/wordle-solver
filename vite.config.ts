import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://himeshahuja.github.io/wordle-solver/
export default defineConfig({
  base: '/wordle-solver/',
  plugins: [react()],
});
