import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'

export default defineConfig(({ command, isPreview }) => ({
  define: { __LOCAL_DEMO__: JSON.stringify(command === 'serve' && !isPreview) },
  plugins: [react(), cloudflare()],
  environments: { client: { build: { target: 'safari15', cssTarget: 'safari15' } } },
}))
