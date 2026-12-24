/**
 * The node-safe surface of the Studio: the capability registry, the headless editor
 * session, frame rendering to SVG and the exporters — everything a server (the MCP server
 * in apps/api) needs, and nothing that touches the DOM or imports CSS.
 *
 * `./index.ts` stays the browser package; this is `@blooby/studio/engine`.
 */
export * from './engine/registry';
export * from './engine/diff';
export { EditorSession, CapabilityError, MCP_WORKFLOW, GUIDE_TOPICS, guide, type OpResult, type OpLog, type Checkpoint, type SessionEvent } from './engine/session';
export * from './engine/output';
export * from './engine/mcpTools';
export { frameSvg, contactSheetSvg, sceneToSvg, type FrameWindow } from './export/frame';
export { sceneAt, evaluateRig, type SceneItem } from './core/scene';
/** bounds of what a scene actually draws — how a card or a thumbnail frames the mascot
 *  rather than the whole composition it sits in */
export { sceneBounds, unionBounds, type Bounds } from './ui/Mascot';
export { bakeLottie, type BakeResult } from './export/lottie';
export { buildDotLottie } from './export/dotlottie';
export { buildRuntimePack } from './export/runtime';
export { buildLive, type LiveOptions } from './export/live';
export { allPresets, searchPresets, presetData, presetTags } from './copilot/agent';
export { ANIMATION_CRAFT } from './copilot/craft';
export { TOOL_DOCS } from './copilot/tools';
export { catalogFromRows } from './core/catalog';
export { compOf } from './core/comp';
export { ensureFonts, fontData, loadFont, missingFonts, setFontSource, downloadFont } from './core/fonts';
export { unzip } from './export/zip';
export { migrateProject, SCHEMA_VERSION } from './core/migrate';
export { packProject, unpackPresets } from './core/presetRefs';
export { defaultProject, builtinPresets, presetPreviewProject } from './core/defaults';
export { SAILORS_PROJECTS, sailorsProject } from './core/sailorsPresets';
export { mascotKitPresets } from './core/mascotKit';
export { activeTimeline, CAMERA_ID, type Project, type Preset, type Expression } from './core/types';
/** core/types.ts as text — the whole data model with the reasoning in its comments */
export { default as PROJECT_TYPES_SOURCE } from './core/types.ts?raw';
/** rule-based characters: the text format, the engine that moves them, and what they export to */
export { parse as parsePuppet, print as printPuppet, type Puppet, type Problem } from './puppet/doc';
export { film, watch, cast, readCues, lengthOf, showing, type Shot, type Cue } from './puppet/frames';
export { markup, type Doc as PuppetDoc, type InputValue } from './puppet/runtime';
export { PLAYER, toBlooby, toWeb, toPage, toScript, toReact, toReactNative, type PuppetFile } from './puppet/export';
export { toLottie as puppetToLottie, toDotLottie as puppetToDotLottie } from './puppet/lottie';
export { review as reviewPuppet, values as puppetValues, groupBox } from './puppet/review';
export { fromSvg as puppetFromSvg } from './puppet/import';
export { DRAW_WELL, PUPPET_GUIDE, PUPPET_WORDS, puppetHelp } from './puppet/guide';
export { CHARACTERS } from './puppet/characters';
export { sheetSvg } from './export/frame';
