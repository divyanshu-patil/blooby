import type { Capability, JsonSchema } from './registry';

/**
 * The registry as MCP tools — shared by the cloud server (apps/api) and the local one
 * (packages/cli), so an agent that has learned one knows the other.
 */
export interface McpTool {
  name: string; title: string; description: string; inputSchema: JsonSchema & { type: 'object' };
  annotations: { title: string; readOnlyHint: boolean; idempotentHint?: boolean; destructiveHint: boolean; openWorldHint: boolean };
}

/** The everyday tools of the compact profile. Each host lists the ones it has; `invoke` reaches the rest. */
export const EVERYDAY = new Set([
  'project_list', 'project_open', 'project_create', 'project_save', 'project_current', 'editor_get_state', 'timeline_get', 'inspector_get',
  'layer_find', 'search', 'capabilities_search', 'capability_get', 'guide_get', 'preset_search', 'preset_get', 'preset_apply', 'preset_save',
  'character_get', 'character_edit', 'render_frame', 'render_sequence', 'evaluate', 'critique', 'export_start', 'job_get', 'history_undo', 'history_redo', 'transaction_begin',
  'transaction_commit', 'transaction_rollback', 'checkpoint_create', 'checkpoint_restore', 'checkpoint_diff', 'batch_execute', 'playhead_set',
  'set_property', 'add_keyframe', 'remove_keyframe', 'move_keyframe', 'add_layer', 'add_text', 'add_emitter', 'add_modifier',
  'set_layer_effect', 'create_preset', 'add_preset_to_timeline', 'apply_squish_preset', 'set_pose', 'add_mascot', 'run_get', 'report_issue',
]);

export const INVOKE: McpTool = {
  name: 'invoke',
  title: 'Run any capability',
  description: 'Runs ANY Blooby capability by its id with its arguments — including every one not listed as a tool of its own here '
    + '(store actions like editor_set_easing, editor_group_layers, editor_add_timeline; text, curve, state-machine and mascot tools…). '
    + 'capabilities_search finds them; capability_get shows one\'s arguments and usage. Same validation, scopes and undo as a direct call.',
  inputSchema: { type: 'object', properties: { capability: { type: 'string' }, args: { type: 'object' } }, required: ['capability'], additionalProperties: false },
  annotations: { title: 'Run any capability', readOnlyHint: false, destructiveHint: false, openWorldHint: false },
};

export function toTool(c: Capability, destructive = false): McpTool {
  const effect = c.mutates ? `changes the project${c.reversible ? ' (undoable)' : ''}` : 'read-only';
  const example = c.examples?.[0] ? `\nExample: ${JSON.stringify(c.examples[0])}` : '';
  return {
    name: c.id, title: c.title,
    description: `${c.description}\n\n[${c.category} · ${c.scope} · ${effect}]${example}`,
    inputSchema: c.inputSchema as McpTool['inputSchema'],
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
