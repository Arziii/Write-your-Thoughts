/// <reference types="vite/client" />

declare module '*.ico' {
  const src: string
  export default src
}

declare module '*.png' {
  const src: string
  export default src
}

declare module '*.md?url' {
  const src: string
  export default src
}

declare module '*.txt?url' {
  const src: string
  export default src
}
