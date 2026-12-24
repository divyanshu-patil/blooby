/** For `import buddy from './buddy.blooby'`: put `/// <reference types="blooby-native/assets" />` once in the app */
declare module '*.blooby' {
  const source: number;
  export default source;
}
