# When something is wrong

## The command line

| You see | Do this |
|---|---|
| `command not found: blooby` | Put `npx` in front: `npx blooby …`. In a folder where it is not installed: `npx @divyanshu-patil/blooby …` |
| A complaint about the Node.js version | Blooby needs 22 or later. `node --version` says what you have |
| `… has 2 problem(s)` | Each one names the line and what to write instead. `npx blooby help puppet <word>` explains that word |
| Boxes instead of letters | The font is not here yet. `npx blooby doctor --fonts "Baloo 2"` fetches it |
| Video or GIF fails | It needs ffmpeg. `npx blooby doctor` says whether it finds it |
| `pull` or `push` stops | The file changed on both sides. `pull <project> other-name.bloobypuppet` puts them next to each other |

`npx blooby doctor` checks all of this at once.

## In your app

| You see | Do this |
|---|---|
| Nothing, or something tiny | Give it a width: `style={{ width: 240 }}`, or `size={240}` in React Native |
| It does not move | Your system asks for less motion. The character respects that. Look in your system's accessibility settings |
| It ignores the pointer | Touch screens have none. It looks where you touch. On the web, check nobody passed `pointer={false}` |
| Your change is not there | You changed the `.bloobypuppet`. Export again: the component is made from it |
| React Native says a package is missing | `npx expo install react-native-svg react-native-reanimated` |

## In the Studio

| You see | Do this |
|---|---|
| A key does nothing | Click the stage first. Letters typed in a field stay in that field |
| A part you cannot select | It is behind another. Click it in the layer list on the left |
| You are lost in the view | [[0]] fits the character in the window |
| You broke it | [[⌘ Z]], as often as you like |

## Tell us

```sh
npx blooby report "what went wrong" --goal "what you wanted" --description "what you saw"
```

It needs no account. It sends what you wrote, your Blooby version and your system, never your files. Paths and tokens are taken out. In the Studio and in AI apps, `report_issue` does the same. You can also [open an issue](https://github.com/divyanshu-patil/blooby/issues).

## Limits

The command line has none: it is your computer. The site and the MCP server do, so that one busy script cannot slow everybody down.

| What | Limit |
|---|---|
| Requests, for one account | 600 a minute |
| Saving a project | 60 a minute |
| Making, copying and publishing things | 30 a minute |
| Copilot | 40 messages a minute |
| Public lists, without an account | 240 a minute for one address |
| MCP | 300 calls, 300 pictures and 120 exports a minute |
| Problem reports | 20 in ten minutes |

Over the limit, the answer is `429` with a `Retry-After` header: the number of seconds to wait. Nothing is lost in the Studio: your work stays on the screen, and it saves when it may.
