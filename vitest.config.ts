import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const requireFromHere = createRequire(import.meta.url)

const config = {
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)).replace(/\/$/u, ''),
      // Test server modules outside Next without loading the client-side guard.
      'server-only': requireFromHere.resolve('next/dist/compiled/server-only/empty'),
    },
  },
}

export default config
