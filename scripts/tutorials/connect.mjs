// The local MCP server, added to one project with one line, and asked for something. The agent is real, on your own plan.
import { browser, film, sleep } from './chrome.mjs';
import { claude, terminal } from './terminal.mjs';

const ASK = 'Make Nori blue, with a yellow party hat that wobbles when it hops.';

export default async function ({ cwd, out }) {
  const env = claude(cwd, ['mcp__blooby'], '--mcp-config .mcp.json'), b = await browser({ width: 1440, height: 900 }), t = await terminal(b, { cwd, cols: 84, rows: 42, side: true, env });
  await film(b, `${out}/connect`, async ({ step, skip }) => {
    step('A character to work on, and its page beside it, so that you see what is changed.');
    await t.run('npx blooby new nori.bloobypuppet --from buddy');
    await t.type('npx blooby preview nori.bloobypuppet &', 22); await t.enter();
    await skip(async () => { await t.until(/http:\/\/\S+:\d+\S*/); await sleep(900); });
    await t.show(/http:\/\/[^\s\x1b]+/.exec(t.text())[0]); await sleep(1500); await t.enter(); await sleep(400);
    step('Add the server with one line. `-s project` keeps it to this folder, in `.mcp.json`; without that it is yours in every folder.');
    await t.run('claude mcp add -s project blooby -- npx blooby mcp'); await sleep(900);
    step('That is all it wrote. Cursor, Claude Desktop and others take the same few lines.');
    await t.run('cat .mcp.json'); await sleep(1800);
    step('Ask, and press [[↵ Enter]]. In a real session it asks you once whether it may use the server.');
    await t.type(`claude -p "${ASK}"`, 24); await sleep(500);
    const ran = t.enterAndWait(); await sleep(1200);
    step('It uses Blooby’s tools to look, change and check. That wait is cut out here.');
    await skip(() => ran); await sleep(2500);
    step('The page has followed the file. Click Nori to see the hat wobble.');
    await b.click([1105, 400], { after: 2600 });
  });
  t.stop(); b.close();
}
