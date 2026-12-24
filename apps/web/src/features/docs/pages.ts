/** Every page of the documentation, in the order it is read. `llms.txt` is made from the same list (vite.docs.ts). */
export interface DocPage { id: string; title: string; about: string; group: string; film?: string }

export const DOCS: DocPage[] = [
  { id: 'start', title: 'Start here', about: 'Which of the three ways in is yours, and a first character in two minutes', group: 'Get started' },
  { id: 'cli', title: 'Command line', about: 'Install it, the loop you work in, every command', group: 'Get started' },
  { id: 'agents', title: 'Coding agents', about: 'Claude Code, Codex, Cursor: the skill, what to ask for, what it costs', group: 'Get started' },
  { id: 'mcp', title: 'MCP', about: 'The local server and the cloud one, and how to connect each app', group: 'Get started' },
  { id: 'app', title: 'In your app', about: 'JavaScript, Lottie, video: inputs, triggers, states', group: 'Use it' },
  { id: 'studio', title: 'The Studio', about: 'The editor in the browser, page by page, and all its keys', group: 'Use it' },
  { id: 'files', title: 'Files', about: 'What goes where, and what is inside a .bloobypuppet', group: 'Use it' },
  { id: 'help', title: 'When something is wrong', about: 'Common problems, reporting one, and the limits', group: 'Use it' },
  { id: 'tutorials', title: 'All tutorials', about: 'Recordings of Blooby being used, key by key', group: 'Tutorials' },
  { id: 'tutorial-cli', title: 'Your first character in the terminal', about: 'Make it, change it, look at it, export it', group: 'Tutorials', film: 'cli' },
  { id: 'tutorial-agent', title: 'Ask a coding agent for one', about: 'From one sentence to a character on the page', group: 'Tutorials', film: 'agent' },
  { id: 'tutorial-draw', title: 'Draw a character in the Studio', about: 'Shapes, a face, and the rules that make it look at you', group: 'Tutorials', film: 'draw' },
  { id: 'tutorial-animate', title: 'Animate it', about: 'A clip, keys, copying them, and easing', group: 'Tutorials', film: 'animate' },
  { id: 'tutorial-rig', title: 'Rig an arm and make it wave', about: 'Bones, binding, IK, a clip, and everything it can be exported as', group: 'Tutorials', film: 'rig' },
  { id: 'tutorial-weights', title: 'Weights: how it bends', about: 'Soft or sharp, point by point, and what must not bend', group: 'Tutorials', film: 'weights' },
  { id: 'tutorial-states', title: 'States, and into your app', about: 'What it does when, tried out and downloaded', group: 'Tutorials', film: 'states' },
  { id: 'tutorial-classic', title: 'Animate the round Blooby', about: 'A ready-made animation, changed on the timeline and exported', group: 'Tutorials', film: 'classic' },
  { id: 'tutorial-connect', title: 'Connect an AI app', about: 'Paste one link, approve it, ask', group: 'Tutorials', film: 'connect' },
  { id: 'tutorial-volt-bones', title: '1. A skeleton for plates', about: 'Bones over a drawing, armour on bones, the other arm for nothing', group: 'Build the robot', film: 'volt-bones' },
  { id: 'tutorial-volt-reach', title: '2. Feet and hands', about: 'IK: feet that stay on the ground, hands on one battery', group: 'Build the robot', film: 'volt-reach' },
  { id: 'tutorial-volt-walk', title: '3. A walk', about: 'One foot, copied half a round later, and the weight of the body', group: 'Build the robot', film: 'volt-walk' },
  { id: 'tutorial-volt-battery', title: '4. A battery that fills', about: 'A mask, and a number from your app that moves a part', group: 'Build the robot', film: 'volt-battery' },
  { id: 'tutorial-volt-toss', title: '5. Throw it and catch it', about: 'Something in the air, and all that makes it believable', group: 'Build the robot', film: 'volt-toss' },
  { id: 'tutorial-volt-states', title: '6. States and export', about: 'Which clip plays when, and into your app', group: 'Build the robot', film: 'volt-states' },
];
