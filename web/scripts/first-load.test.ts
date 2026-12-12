import { readFileSync } from 'node:fs'
import { build } from 'vite'
import { expect, test } from 'vitest'

test('the production bundle contains one lazy course map per indexed undergraduate CCSE major', async () => {
  const catalog: { id: string; college: string; level: string }[] = JSON.parse(readFileSync(
    new URL('../../data/2026-2027/majors.json', import.meta.url), 'utf8'))
  const expected = catalog
    .filter((m) => m.college === 'College of Computing and Software Engineering' && m.level === 'undergraduate')
    .map((m) => m.id).sort()
  expect(expected).toContain('bs-cs')

  const result = await build({ logLevel: 'silent', build: { write: false } })
  if (!('output' in result)) throw new Error('Expected a single app build')
  const chunks = result.output.filter((output) => output.type === 'chunk')
  const staticImports = new Set(chunks.flatMap((chunk) => chunk.imports))
  const initial = new Set(chunks.filter((chunk) => chunk.isEntry).map((chunk) => chunk.fileName))
  for (const name of initial) {
    const chunk = chunks.find((item) => item.fileName === name)!
    for (const dependency of chunk.imports) initial.add(dependency)
    expect(chunk.moduleIds.some((id) => /node_modules\/(?:@xyflow|@dagrejs)\/.*\.js/.test(id))).toBe(false)
  }
  const bundled: string[] = []
  for (const chunk of chunks) {
    for (const id of chunk.moduleIds) {
      const match = id.match(/\/([^/]+)\/courses\.json$/)
      if (!match) continue
      expect(chunk.isDynamicEntry, id).toBe(true)
      expect(chunk.facadeModuleId).toBe(id)
      expect(staticImports.has(chunk.fileName), id).toBe(false)
      bundled.push(match[1])
    }
  }
  expect(bundled.sort()).toEqual(expected)
}, 30_000)
