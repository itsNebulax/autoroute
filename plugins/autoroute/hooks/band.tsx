// The row above the prompt: where the last message was sent, and buttons instead of commands.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { fastRoute, rated, sanitize, whoDoes } from '../lib/tier.mjs'
import type { Settings } from '../types'

const settings = atom({ plugin: 'autoroute', key: 'settings' } as const, null)
const last = atom({ plugin: 'autoroute', key: 'last' } as const, '')
const rate = atom({ plugin: 'autoroute', key: 'rate' } as const, '' as '' | 'large' | 'visual') // the kind of hand-over the buttons rate

const title = (s: string) => s[0]!.toUpperCase() + s.slice(1)

// The data folder of this install, named by Claude Code after the plugin and where it came from.
let found: string | null = null // this install's folder, once its mark is seen

async function dataDir($: EngineInterface) {
  if (found) return found
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
  const data = `${(await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${home}/.claude`}/plugins/data`
  const names = (await $.fs.list(data).catch(() => [])).map(d => d.name).filter(n => n.startsWith('autoroute'))
  const id = await $.session.id()
  // the Node hooks mark their folder at session start; before that, take one that has settings
  for (const file of [`sessions/${id}/meta/here.json`, 'config.json']) {
    for (const name of names) {
      if (!(await $.fs.exists(`${data}/${name}/${file}`))) continue
      // only the session mark is certain enough to remember
      if (file.startsWith('sessions/')) found = `${data}/${name}`
      return `${data}/${name}`
    }
  }
  return `${data}/${names[0] ?? 'autoroute-inline'}`
}

/** The settings, `{}` when there are none yet, null when the file does not parse. */
async function readConfig($: EngineInterface): Promise<Record<string, any> | null> {
  const file = `${await dataDir($)}/config.json`
  try {
    // some editors start a file with a byte order mark, which JSON.parse rejects
    return JSON.parse(String(await $.fs.read(file)).replace(/^\u{FEFF}/u, ''))
  } catch {
    return (await $.fs.exists(file)) ? null : {}
  }
}

// Starting Node costs about 0.2 s, so only prompts that need stored state wait for it. Gives its note.
async function runHook($: EngineInterface, input: object) {
  const data = await dataDir($)
  const ran = await $.process.run(['node', `${$.plugin.root}/scripts/hook.mjs`], { stdin: JSON.stringify(input), env: { CLAUDE_PLUGIN_DATA: data } })
  const out = ran.stdout ? JSON.parse(ran.stdout) : null
  if (out?.systemMessage) $.ui.toast(out.systemMessage)
  return (out?.hookSpecificOutput?.additionalContext as string | undefined) ?? null
}

/** What the Node hook says about an edit while a worker runs. */
async function askGuard($: EngineInterface, tool_name: string, tool_input: object, agent_id?: string) {
  const [session_id, cwd] = await Promise.all([$.session.id(), $.session.cwd()])
  const data = await dataDir($)
  const input = { hook_event_name: 'PreToolUse', session_id, cwd, tool_name, tool_input, agent_id }
  const ran = await $.process.run(['node', `${$.plugin.root}/scripts/hook.mjs`], { stdin: JSON.stringify(input), env: { CLAUDE_PLUGIN_DATA: data } })
  return ran.stdout ? JSON.parse(ran.stdout).hookSpecificOutput : null
}

async function show($: EngineInterface, raw: Record<string, any>) {
  const next: Settings = sanitize(raw)
  await update($, settings, () => next)
}

/** Whether a worker was started in this session. Only then can Node name one to go on with. */
async function hasWorkers($: EngineInterface) {
  const agents = await $.fs.list(`${await dataDir($)}/sessions/${await $.session.id()}/agents`).catch(() => [])
  return agents.length > 0
}

async function change($: EngineInterface, patch: Partial<Settings>) {
  const old = await readConfig($)
  // never write over a file someone is editing by hand
  if (old === null) return $.ui.toast('AutoRoute: config.json is not valid JSON, so it was left as it is')
  const raw = { ...old, ...patch }
  await $.fs.write(`${await dataDir($)}/config.json`, `${JSON.stringify(raw, null, 2)}\n`)
  await show($, raw)
}

/** Only a repeated "not needed" changes anything: it makes AutoRoute surer before the next hand-over of that kind. */
async function judge($: EngineInterface, kind: 'large' | 'visual', good: boolean) {
  await update($, rate, () => '') // first, so a second press finds no button
  const { feedback } = sanitize((await readConfig($)) ?? {})
  await change($, { feedback: { ...feedback, [kind]: rated(feedback[kind], good) } })
}

// One note per load saying the app asked for the row, so "no bar" can be told apart from "never drawn".
async function noteDrawn($: EngineInterface, surface: string) {
  try {
    const file = `${await dataDir($)}/band-seen.json`
    await $.fs.write(file, JSON.stringify({ surface, at: await $.clock.now() }))
  } catch {
    /* only a diagnostic */
  }
}

async function readModel($: EngineInterface) {
  try {
    return /haiku|sonnet|opus|fable/.exec(await $.session.model())?.[0] ?? null
  } catch {
    return null
  }
}

export const register: Register = on => {
  let noted = false
  let handing: '' | 'large' | 'visual' = '' // what the last note was about, until a worker starts
  on('session.start', async ($, e, next) => {
    const config = (await readConfig($)) ?? {}
    await show($, config)
    fastRoute('animate the door. Then add tests to all 12 modules in src. '.repeat(20), config, null) // the first run of the sorter is the slow one: spend it here
    return next(e)
  })

  // The app's own prompt event: it carries the permission mode and fires for commands and worker reports too.
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const below = await next(e)
    // a background command reporting back: with no worker ever started, Node has nothing to say or record
    if (e.prompt?.trimStart().startsWith('<task-notification>') && !(await hasWorkers($))) return below
    // the model is asked every time: after /model an older answer would sort this message wrongly
    const [config, model] = await Promise.all([readConfig($), readModel($)])
    const raw = config ?? {}
    const fast = fastRoute(e.prompt ?? '', raw, model, e.permission_mode === 'plan')
    const ran = runHook($, e).catch(() => null) // bookkeeping only, unless its note is needed
    const note = fast.wait || (fast.note && (await hasWorkers($))) ? ((await ran) ?? fast.note) : fast.note
    await show($, raw)
    if (fast.task !== null) {
      const who = whoDoes(note, model) + (fast.would ? ` (shadow: ${whoDoes(fast.would, model)})` : '')
      await update($, last, () => (fast.task ? who : '')).catch(() => {})
      handing = (note?.includes('autoroute:') && fast.kind) || ''
      await update($, rate, () => (fast.would && fast.kind) || '').catch(() => {})
    }
    return note ? { ...below, additionalContext: [...(below.additionalContext ?? []), note] } : below
  }).catch((_$, e, next) => next(e)) // a broken band must never swallow a message

  // Two agents must not edit one file. Only a running worker makes that possible, so other edits do not start Node.
  on('tool.call', { tool: ['Edit', 'Write', 'NotebookEdit'] }, async ($, e, next) => {
    const running = await $.fs.list(`${await dataDir($)}/sessions/${await $.session.id()}/active`).catch(() => [])
    if (!running.length) return next(e)
    const file = { file_path: 'file_path' in e ? e.file_path : undefined, notebook_path: 'notebook_path' in e ? e.notebook_path : undefined }
    const says = await askGuard($, e.tool, file, e.agentId).catch(() => null)
    if (says?.permissionDecision === 'deny') return { deny: says.permissionDecisionReason }
    const ran = await next(e)
    return says?.additionalContext && ran.deny === undefined ? { ...ran, context: [...(ran.context ?? []), says.additionalContext] } : ran
  }).catch((_$, e, next) => next(e)) // a broken guard must never stop an edit

  // Claude can overrule a note, so there is something to rate only once a worker starts.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const ran = await next(e)
    if (handing && ran.deny === undefined && String(e.subagent_type).startsWith('autoroute:')) {
      const kind = handing
      handing = ''
      await update($, rate, () => kind).catch(() => {})
    }
    return ran
  }).catch((_$, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!noted) {
      noted = true
      await noteDrawn($, e.surface)
    }
    if (e.props.hasSurvey) return next(e)
    const now = (await read($, settings)) ?? sanitize((await readConfig($)) ?? {})
    // Other mods share this slot: theirs stays below ours.
    const below = await next(e).catch(() => undefined)
    const sent = await read($, last)
    const kind = now.enabled ? ((await read($, rate)) as '' | 'large' | 'visual') : ''
    const { Box, Button, Text } = $.ui.resolve(e)
    const status = !now.enabled ? 'off' : sent || (now.pin === 'none' ? 'sorting by task' : `always ${title(String(now.pin))}`)

    const mine = (
      <Box gap="sm">
        <Text bold>AutoRoute</Text>
        <Text dimColor>{status}</Text>
        {kind ? <Button key="good" label="Good call" onPress={() => judge($, kind, true)} /> : null}
        {kind ? <Button key="bad" label="Not needed" onPress={() => judge($, kind, false)} /> : null}
        {['none', 'haiku', 'sonnet', 'opus'].map(model => (
          <Button
            key={model}
            label={`${now.pin === model ? '● ' : ''}${model === 'none' ? 'Auto' : title(model)}`}
            onPress={() => change($, { pin: model, enabled: true })}
          />
        ))}
        <Button key="power" label={now.enabled ? 'Off' : 'On'} onPress={() => change($, { enabled: !now.enabled })} />
      </Box>
    )
    return below ? (
      <Box flexDirection="column">
        {mine}
        {below}
      </Box>
    ) : (
      mine
    )
  })
}
