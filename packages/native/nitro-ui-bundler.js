import { readFile } from 'node:fs/promises';

/**
 * For NitroUI's bundler, so that `import buddy from './buddy.blooby'` gives a source. In app.json:
 *   "bundler": { "plugins": ["@divyanshu-patil/blooby-native/nitro-ui-bundler"] }
 * A character is a few KB, so it travels inside the bundle: there from the first frame, and updated with it.
 */
export default () => ({
  name: 'blooby',
  async load(id) {
    if (!id.endsWith('.blooby')) return null;
    this.addWatchFile(id);
    return { code: `export default ${JSON.stringify({ uri: `data:application/octet-stream;base64,${await readFile(id, 'base64')}` })}`, moduleType: 'js' };
  },
});
