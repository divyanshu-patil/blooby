/** The same for NitroUI, whose bundler plugin puts the character itself in the import */
declare module '*.blooby' {
  const source: { uri: string };
  export default source;
}
