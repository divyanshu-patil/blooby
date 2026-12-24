/** Every page of the documentation, in the order it is read. `llms.txt` is made from the same list (vite.docs.ts). */
export interface DocPage { id: string; title: string; about: string; group: string; film?: string }

export const DOCS: DocPage[] = [
  { id: 'start', title: 'Start here', about: 'Which of the three ways in is yours, and a first character in two minutes', group: 'Get started' },
  { id: 'cli', title: 'Command line', about: 'Install it, the loop you work in, every command', group: 'Get started' },
  { id: 'agents', title: 'Coding agents', about: 'Claude Code, Codex, Cursor: the skill, what to ask for, what it costs', group: 'Get started' },
  { id: 'mcp', title: 'MCP', about: 'The local server and the cloud one, and how to connect each app', group: 'Get started' },
  { id: 'app', title: 'In your app', about: 'React, React Native, the web, Lottie: props, triggers, states', group: 'Use it' },
  { id: 'studio', title: 'The Studio', about: 'The editor in the browser, page by page, and all its keys', group: 'Use it' },
  { id: 'files', title: 'Files', about: 'What goes where, and what is inside a .bloobypuppet', group: 'Use it' },
  { id: 'help', title: 'When something is wrong', about: 'Common problems, reporting one, and the limits', group: 'Use it' },
  { id: 'tutorials', title: 'All tutorials', about: 'Recordings of Blooby being used, key by key', group: 'Tutorials' },
  { id: 'tutorial-cli', title: 'Your first character in the terminal', about: 'Make it, change it, look at it, export it', group: 'Tutorials', film: 'cli' },
  { id: 'tutorial-agent', title: 'Ask a coding agent for one', about: 'From one sentence to a component on the page', group: 'Tutorials', film: 'agent' },
  { id: 'tutorial-draw', title: 'Draw a character in the Studio', about: 'Shapes, a face, and the rules that make it look at you', group: 'Tutorials', film: 'draw' },
  { id: 'tutorial-animate', title: 'Animate it', about: 'A clip, keys, copying them, and easing', group: 'Tutorials', film: 'animate' },
  { id: 'tutorial-states', title: 'States, and into your app', about: 'What it does when, tried out and downloaded', group: 'Tutorials', film: 'states' },
  { id: 'tutorial-classic', title: 'Animate the round Blooby', about: 'A ready-made animation, changed on the timeline and exported', group: 'Tutorials', film: 'classic' },
  { id: 'tutorial-connect', title: 'Connect an AI app', about: 'Paste one link, approve it, ask', group: 'Tutorials', film: 'connect' },
];
