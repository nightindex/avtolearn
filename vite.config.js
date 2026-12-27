import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (key && !key.startsWith('sb_publishable_')) {
    throw new Error('Use a Supabase publishable key for VITE_SUPABASE_PUBLISHABLE_KEY.')
  }
  if (Object.entries(env).some(([name, value]) =>
    /SECRET|SERVICE_ROLE|PRIVATE_KEY|PASSWORD/i.test(name) ||
    /^(sb_secret_|GOCSPX-|-----BEGIN .*PRIVATE KEY)/.test(value.trim())
  )) {
    throw new Error('Remove private credentials from public VITE_ variables.')
  }
  // Keep lesson bodies out of the search bundle. The reader fetches them on demand.
  const lessons = JSON.parse(readFileSync('public/catalog/lessons.json', 'utf8'))
  return {
    plugins: [react()],
    define: { __LESSON_TITLES__: JSON.stringify(lessons.map(({ id, title }) => ({ id, title }))) },
    build: { assetsDir: 'bundle' },
  }
})
