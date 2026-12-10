declare module 'virtual:owlpath-majors' {
  const majors: (import('./dataset').MajorEntry & { load(): Promise<import('./types').Dataset> })[]
  export default majors
}
