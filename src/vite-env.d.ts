/// <reference types="vite/client" />

declare const __APP_VERSION__: string
declare const __APP_COMMIT_SHA__: string
declare const __APP_BUILD_TIME__: string

/** The module, bundled as the text of a classic script (scripts/vite/chart-builds.mjs). */
declare module '*.ts?script' {
  const code: string
  export default code
}
