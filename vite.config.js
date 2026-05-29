import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/20260529/'   // 這裡請確保與你的 GitHub Repository 名稱一致
})