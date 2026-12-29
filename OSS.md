# Open-source tool routing

AutoRoute can tell Claude to hand heavy extraction work to free, self-hostable tools. The plugin hook never starts those tools and never opens a network connection. It only adds a short hint when a prompt matches an enabled profile.

## Profiles

| Profile | Group | Use it for |
| --- | --- | --- |
| `crawl4ai` | scrape | Fetch a page and return clean Markdown |
| `scrapling` | scrape | Structured CSS/XPath extraction |
| `searxng` | search | Local web search |
| `playwright` | browser | Click, type, screenshot through Playwright MCP |
| `browseruse` | browser | Multi-step browser tasks |
| `steel` | browser | Isolated Steel Browser sessions |
| `activepieces` | workflow | Workflow automation |
| `windmill` | workflow | Script and workflow jobs |
| `kokoro` | tts | Local CPU text-to-speech with Kokoro-82M |
| `qwen3tts` | tts | Optional Qwen3-TTS |
| `chatterbox` | tts | Optional Chatterbox |
| `e2b` | sandbox | Isolated code sandbox |
| `daytona` | sandbox | Isolated workspace |

Routing stays off until you opt in. If you turn it on without choosing a profile, all of them are on.

## Install

AutoRoute does not install these tools. Set each one up from its own project page.

Then in Claude Code:

```
/autoroute:config set oss.enabled on
/autoroute:tools enable crawl4ai
/autoroute:tools
```

## Why this saves tokens

Raw HTML, search result pages and browser DOM dumps are expensive to read with Claude. The open-source tool does the extraction. Claude reads the short result.
