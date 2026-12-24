/** The Studio's own characters, for the example apps: pnpm characters */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { toBinary } from '../../studio/src/puppet/binary';
import { compile } from '../../studio/src/puppet/compile';
import { parse } from '../../studio/src/puppet/doc';

const from = join(import.meta.dirname, '../../studio/src/puppet/characters'), to = join(import.meta.dirname, '../example/characters');
for (const f of readdirSync(from).filter((x) => x.endsWith('.bloobypuppet'))) {
  const bytes = await toBinary(compile(parse(readFileSync(join(from, f), 'utf8')).puppet));
  writeFileSync(join(to, f.replace('.bloobypuppet', '.blooby')), bytes);
  console.log(f, bytes.length);
}
