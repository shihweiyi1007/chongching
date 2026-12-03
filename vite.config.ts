import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base 要和 GitHub repo 名稱一致，GitHub Pages 才找得到檔案
export default defineConfig({
  base: '/chongching/',
  plugins: [react()],
});
