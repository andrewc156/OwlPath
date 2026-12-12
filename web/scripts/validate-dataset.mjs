// Structural checks for data/<year>/courses.json, used by the production build guard.
// Mirrors the pipeline's validator so hand edits can't ship a silently wrong graph.

const GRADES = new Set(['A', 'B', 'C', 'D'])
// Same patterns as data/schema/courses.schema.json.
const GROUP = /^(core-field|major-required|major-elective|major-project|gen-ed-math|prereq-only|conc-[a-z0-9]+(-[a-z0-9]+)*)$/
// catalogUrl feeds the "View in catalog" link's href, so only KSU catalog pages may ship.
const CATALOG_URL = /^https:\/\/catalog\.kennesaw\.edu\//

/** @returns {string[]} error messages; empty means valid. */
export function validateDataset(data) {
  const errors = []
  if (!data || !Array.isArray(data.courses) || data.courses.length === 0) {
    return ['courses must be a non-empty array']
  }
  const ids = new Set()
  for (const c of data.courses) {
    if (!c || typeof c.id !== 'string') {
      errors.push('every course needs a string id')
      continue
    }
    if (ids.has(c.id)) errors.push(`duplicate id ${c.id}`)
    ids.add(c.id)
    if (typeof c.catalogUrl !== 'string' || !CATALOG_URL.test(c.catalogUrl)) {
      errors.push(`${c.id}: catalogUrl must start with https://catalog.kennesaw.edu/`)
    }
  }

  const check = (owner, logic) => {
    if (logic === null || logic === undefined) return
    if (typeof logic === 'string') {
      if (!ids.has(logic)) errors.push(`${owner}: unknown course "${logic}"`)
      return
    }
    if (typeof logic !== 'object') {
      errors.push(`${owner}: invalid requirement ${JSON.stringify(logic)}`)
      return
    }
    if (Array.isArray(logic.and) || Array.isArray(logic.or)) {
      const children = logic.and ?? logic.or
      if (children.length === 0) errors.push(`${owner}: empty and/or group`)
      children.forEach((child) => check(owner, child))
      return
    }
    if ('qualification' in logic) {
      if (typeof logic.qualification !== 'string' || !logic.qualification.trim() || Object.keys(logic).length !== 1) {
        errors.push(`${owner}: invalid qualification`)
      }
      return
    }
    if ('concurrent' in logic && logic.concurrent !== true) errors.push(`${owner}: invalid concurrent flag`)
    if ('minTerms' in logic && (!Number.isSafeInteger(logic.minTerms) || logic.minTerms < 2)) {
      errors.push(`${owner}: invalid minTerms "${logic.minTerms}"`)
    }
    if ('minGrade' in logic && !GRADES.has(logic.minGrade)) {
      errors.push(`${owner}: invalid minGrade "${logic.minGrade}"`)
    }
    if (typeof logic.course === 'string') {
      if (!ids.has(logic.course)) errors.push(`${owner}: unknown course "${logic.course}"`)
    } else if ('courseOrHigher' in logic) {
      if (typeof logic.courseOrHigher !== 'string' || !/^[A-Z]{2,4} \d{4}[A-Z]?$/.test(logic.courseOrHigher)
          || Object.keys(logic).some((key) => key !== 'courseOrHigher' && key !== 'minGrade')) {
        errors.push(`${owner}: invalid course-or-higher requirement ${JSON.stringify(logic)}`)
      }
    } else if (typeof logic.external !== 'string') {
      errors.push(`${owner}: invalid requirement ${JSON.stringify(logic)}`)
    }
  }

  for (const c of data.courses) {
    if (!c || typeof c.id !== 'string') continue
    check(c.id, c.prereqs)
    check(c.id, c.coreqs)
  }

  const p = data.program
  if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.filters)) {
    errors.push('program: missing id/name/filters')
  }
  if (p?.creditBlocks !== undefined && (!Array.isArray(p.creditBlocks) || p.creditBlocks.some((block) =>
    !block || typeof block.label !== 'string' || !block.label.trim() || !CATALOG_URL.test(block.url) ||
    !Array.isArray(block.courses) || !block.courses.length || block.courses.some((id) => typeof id !== 'string')))) {
    errors.push('program: invalid credit blocks')
  }
  const used = new Set()
  for (const c of data.courses) {
    if (!c || !Array.isArray(c.groups)) continue
    for (const g of c.groups) {
      if (typeof g === 'string' && GROUP.test(g)) used.add(g)
      else errors.push(`${c.id}: invalid group ${JSON.stringify(g)}`)
    }
  }
  if (p && Array.isArray(p.filters)) {
    for (const f of p.filters) {
      for (const g of f?.groups ?? []) if (!used.has(g)) errors.push(`program: filter group "${g}" is used by no course`)
    }
  }
  const requirements = []
  if (!Array.isArray(data.choices)) {
    errors.push('choices must be an array')
  } else {
    for (const choice of data.choices) {
      if (!Array.isArray(choice) || choice.length < 2) {
        errors.push(`choices: ${JSON.stringify(choice)} needs at least two options`)
        continue
      }
      const options = []
      for (const option of choice) {
        const sequence = Array.isArray(option)
        const courses = sequence ? option : [option]
        if (sequence && (courses.length < 2 || new Set(courses).size !== courses.length)) {
          errors.push(`choices: invalid course sequence ${JSON.stringify(option)}`)
        }
        for (const id of courses) {
          if (typeof id !== 'string') errors.push(`choices: invalid course id ${JSON.stringify(id)}`)
          else if (!ids.has(id)) errors.push(`choices: unknown course ${id}`)
        }
        options.push(courses)
      }
      requirements.push(options)
    }
  }
  const hidden = data.lessCommon ?? []
  if (!Array.isArray(hidden)) {
    errors.push('lessCommon must be an array')
  } else {
    for (const id of hidden) {
      if (!ids.has(id)) errors.push(`lessCommon: unknown course ${id}`)
      const shown = requirements.some((options) =>
        options.some((courses) => courses.includes(id))
        && options.some((courses) => courses.every((course) => !hidden.includes(course))))
      if (!shown) errors.push(`lessCommon: ${id} needs an either/or requirement with a shown option`)
    }
  }
  return errors
}
