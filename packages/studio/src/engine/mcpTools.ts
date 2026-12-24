import type { Capability, JsonSchema } from './registry';

/**
 * The registry as MCP tools — shared by the cloud server (apps/api) and the local one
 * (packages/cli), so an agent that has learned one knows the other.
 */
export interface McpTool {
  name: string; title: string; description: string; inputSchema: JsonSchema & { type: 'object' };
  annotations: { title: string; readOnlyHint: boolean; idempotentHint?: boolean; destructiveHint: boolean; openWorldHint: boolean };
}

/**
 * The everyday tools of the compact profile. Each host lists the ones it has; `invoke` reaches the rest.
 * Every tool listed is read again on every turn of every conversation, so one earns its place by being used in most of them.
 */
export const EVERYDAY = new Set([
  'project_list', 'project_open', 'project_create', 'project_save', 'editor_get_state', 'search', 'capability_get', 'guide_get',
  'preset_search', 'preset_get', 'preset_apply', 'character_get', 'character_edit', 'render_frame', 'render_sequence', 'critique',
  'export_start', 'job_get', 'history_undo', 'batch_execute', 'set_property', 'add_keyframe', 'add_layer', 'report_issue',
]);

export const INVOKE: McpTool = {
  name: 'invoke',
  title: 'Run any capability',
  description: 'Runs ANY Blooby capability by its id with its arguments — including every one not listed as a tool of its own here '
    + '(store actions like editor_set_easing, editor_group_layers, editor_add_timeline; text, curve, state-machine and mascot tools…). '
    + 'search finds them; capability_get shows one\'s arguments and usage. Same validation, scopes and undo as a direct call.',
  inputSchema: { type: 'object', properties: { capability: { type: 'string' }, args: { type: 'object' } }, required: ['capability'], additionalProperties: false },
  annotations: { title: 'Run any capability', readOnlyHint: false, destructiveHint: false, openWorldHint: false },
};

/** taken by every edit: listed so a strict client lets them through, explained by SHARED_HELP */
const SHARED = new Set(['requestId', 'dryRun', 'expectedRevision']);
export const SHARED_HELP = 'Every edit also takes dryRun (true: say what would change, change nothing), requestId (a retry with the same one is not done twice) and expectedRevision (refuse unless the project is still at that revision).';

export function toTool(c: Capability, destructive = false): McpTool {
  const effect = c.mutates ? `changes the project${c.reversible ? ' (undoable)' : ''}` : 'read-only';
  const example = c.examples?.[0] ? `\nExample: ${JSON.stringify(c.examples[0])}` : '';
  // the schema has the arguments already, and what every edit takes is said once, in the instructions
  const { properties, ...schema } = c.inputSchema as McpTool['inputSchema'] & { properties?: Record<string, object> };
  const own = Object.fromEntries(Object.entries(properties ?? {}).map(([k, v]) => [k, SHARED.has(k) ? {} : v]));
  return {
    name: c.id, title: c.title,
    description: `${c.description.split('\n\nArguments:')[0]}\n[${effect}]${example}`,
    inputSchema: { ...schema, properties: own } as McpTool['inputSchema'],
    annotations: {
      title: c.title, readOnlyHint: !c.mutates, idempotentHint: !c.mutates, openWorldHint: false,
      destructiveHint: destructive || /^(remove|delete)_|_(remove|delete)/.test(c.id),
    },
  };
}

/** The one tool that is about Blooby and not about the project: the same in both servers, and `blooby report`. */
export const REPORT_HELP = 'Tells the people who make Blooby what you could not do, or what went wrong. Use it EVERY time a tool fails in a way its message does not explain, something you were asked for has no tool, '
  + 'the result is not what the tools promised, or you had to work around Blooby. One report per problem, when you meet it; then carry on. Write it for someone who was not there. '
  + 'Nothing private: no names, file contents, addresses, keys or code of the person you work for.';
export const REPORT_SCHEMA: JsonSchema = {
  type: 'object', required: ['title', 'goal', 'description'], additionalProperties: false,
  properties: {
    title: { type: 'string', description: 'The problem in one line: what fails, on what' },
    goal: { type: 'string', description: 'What you were trying to make or do, and for what' },
    description: { type: 'string', description: 'What you ran, what you expected, what happened (the exact error), and what you did instead' },
    kind: { type: 'string', enum: ['failed', 'missing', 'confusing'], description: 'failed: it should have worked. missing: there is no way to do it. confusing: it worked after too much guessing' },
  },
};

/** A result as the text an agent reads, cut before it can fill a context window. */
export function resultText(v: unknown): string {
  const s = JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? Number(x) : x instanceof Set ? [...x] : x), 1);
  return s.length > 80_000 ? `${s.slice(0, 80_000)}\n… [cut at 80,000 characters — narrow the request]` : s;
}
