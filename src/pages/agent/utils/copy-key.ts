/** The key under which the copy names an option of a node: `remove_first` is
 * `removeFirst` there. lodash's `camelCase` would do, but it brings its word
 * tables for every script, and the canvas needs this on first load. */
export const copyKey = (option: string) =>
  option.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())
