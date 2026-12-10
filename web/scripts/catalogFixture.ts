/// <reference types="node" />
// Logic and component tests also exercise preserved maps outside the active site scope.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalize } from '../src/data/normalize'
import type { Dataset } from '../src/data/types'

export function catalogFixture(id: string) {
  const path = resolve(import.meta.dirname, '../../data/2026-2027', id, 'courses.json')
  return normalize(JSON.parse(readFileSync(path, 'utf8')) as Dataset)
}
