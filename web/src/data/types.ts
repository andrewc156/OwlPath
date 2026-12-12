// Data schema: docs/superpowers/specs/2026-11-06-owlpath-design.md

export type Grade = 'A' | 'B' | 'C' | 'D'

/** A plain string is an in-graph course with minimum grade C. */
export type Leaf =
  | string
  | { qualification: string }
  | { course: string; minGrade?: Grade; minTerms?: number; inactive?: boolean; concurrent?: boolean }
  | { external: string; minGrade?: Grade; minTerms?: number; inactive?: boolean; concurrent?: boolean }
  | { courseOrHigher: string; minGrade?: Grade }

export type Logic = Leaf | { and: Logic[] } | { or: Logic[] }

/**
 * core-field | major-required | major-elective | major-project | gen-ed-math | prereq-only,
 * or a concentration "conc-<words>" (lowercase, digits, hyphens). Pattern is in courses.schema.json.
 */
export type Group = string

export interface Course {
  id: string
  title: string
  credits: string
  description: string
  catalogYear: string
  catalogUrl: string
  groups: Group[]
  prereqs: Logic | null
  coreqs: Logic | null
  majorDependentPrereqs?: boolean
  notes: string[]
}

/** One "Show" filter option: the courses in any of `groups`, plus their prerequisite chains. */
export type FilterOption = { label: string; groups: Group[] }

export type Program = {
  id: string
  name: string
  filters: FilterOption[]
  creditBlocks?: { label: string; courses: string[]; url: string }[]
}

export interface Dataset {
  catalogYear: string
  source: string
  program: Program
  /** Choose one option per requirement. A course array is a sequence taken as a unit. */
  choices: (string | string[])[][]
  /** Either/or options most students skip; hidden on the map until needed. Absent means none. */
  lessCommon?: string[]
  /** True once a person reviewed this major; absent means false (auto-built). */
  checked?: boolean
  courses: Course[]
}

// Normalized forms: every leaf is an object with an explicit grade.

// Written as a union of two object types (not kind: 'course' | 'external') so TypeScript narrows on `kind`.
export type NLeaf = { kind: 'course'; id: string; minGrade: Grade; minTerms?: number; inactive?: boolean; concurrent?: boolean } | { kind: 'external'; id: string; minGrade: Grade; minTerms?: number; inactive?: boolean; concurrent?: boolean }
export type NExpr = NLeaf | { kind: 'qualification'; text: string } | { kind: 'course-or-higher'; id: string; minGrade: Grade } | { kind: 'and' | 'or'; children: NExpr[] }
export type NCourse = Omit<Course, 'prereqs' | 'coreqs'> & { prereqs: NExpr | null; coreqs: NExpr | null }
/** One requirement, with each alternative normalized to its ordered list of courses. */
export type NChoice = string[][]
export type NDataset = {
  catalogYear: string
  source: string
  program: Program
  choices: NChoice[]
  lessCommon: Set<string>
  checked: boolean
  courses: NCourse[]
  requiredTerms: Map<string, number>
  byId: Map<string, NCourse>
}
