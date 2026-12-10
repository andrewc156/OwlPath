/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, normalizePath, type Plugin } from 'vite'

// Generate only the lazy imports the site offers. A wildcard import would ship
// course maps for every college, even if the picker hid most of them.
function ccseMajors(): Plugin {
  const moduleId = 'virtual:owlpath-majors'
  const dataDir = new URL('../data/2026-2027/', import.meta.url)
  const indexPath = fileURLToPath(new URL('majors.json', dataDir))
  return {
    name: 'owlpath-majors',
    resolveId(id) {
      if (id === moduleId) return '\0' + moduleId
    },
    load(id) {
      if (id !== '\0' + moduleId) return
      this.addWatchFile(indexPath)
      const catalog: { college: string; id: string }[] = existsSync(indexPath)
        ? JSON.parse(readFileSync(indexPath, 'utf8')) : []
      const majors = catalog.filter((major) => major.college === 'College of Computing and Software Engineering')
      if (!majors.length && this.environment.config.command === 'build' && !process.env.VITE_ALLOW_SAMPLE) {
        this.error('OwlPath: no CCSE majors in the catalog index')
      }
      const entries = majors.map((major) => {
        const path = normalizePath(fileURLToPath(new URL(`${major.id}/courses.json`, dataDir)))
        return `{ ...${JSON.stringify(major)}, load: () => import(${JSON.stringify(path)}).then(m => m.default) }`
      })
      return `export default [${entries.join(',\n')}]`
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ccseMajors()],
  base: '/OwlPath/',
  // The app imports the dataset from ../data at the repo root.
  server: { fs: { allow: ['..'] } },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
