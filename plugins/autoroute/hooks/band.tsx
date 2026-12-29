// The row above the prompt: where the last message was sent, and buttons instead of commands.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { sortFor } from '../lib/classify.mjs'
import { fastRoute, isFast } from '../lib/tier.mjs'
import type { Settings } from '../types'

const settings = atom({ plugin: 'autoroute', key: 'settings' } as const, null)
const last = atom({ plugin: 'autoroute', key: 'last' } as const, '')

const MODELS = { light: 'haiku', standard: 'sonnet', heavy: 'opus' }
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
  if (!(await $.fs.exists(file))) return {}
  try {
    return JSON.parse(String(await $.fs.read(file)))
  } catch {
    return null
  }
}

// Starting Node costs about 0.2 s, so only prompts that need stored state wait for it.
async function runHook($: EngineInterface, input: object) {
  const data = await dataDir($)
  const ran = await $.process.run(['node', `${$.plugin.root}/scripts/hook.mjs`], { stdin: JSON.stringify(input), env: { CLAUDE_PLUGIN_DATA: data } })
  return ran.stdout ? JSON.parse(ran.stdout) : null
}

async function show($: EngineInterface, raw: Record<string, any>) {
  const next: Settings = { enabled: raw.enabled !== false, pin: raw.pin ?? 'none', delegate: raw.delegate ?? 'big' }
  await update($, settings, () => next)
}

async function change($: EngineInterface, patch: Partial<Settings>) {
  const old = await readConfig($)
  // never write over a file someone is editing by hand
  if (old === null) return $.ui.toast('AutoRoute: config.json is not valid JSON, so it was left as it is')
  const raw = { ...old, ...patch }
  await $.fs.write(`${await dataDir($)}/config.json`, `${JSON.stringify(raw, null, 2)}\n`)
  await show($, raw)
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
  let model: string | null = null // kept from the last message, so sorting never asks and waits
  on('session.start', async ($, e, next) => {
    const config = (await readConfig($)) ?? {}
    await show($, config)
    model = await readModel($)
    fastRoute('animate the door', config, null) // the first run of the sorter is the slow one: spend it here
    return next(e)
  })

  // The app's own prompt event: it carries the permission mode and fires for commands and worker reports too.
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const below = await next(e)
    const raw = (await readConfig($)) ?? {}
    const text = e.prompt ?? ''
    let note: string | null = null
    if (isFast(text, raw)) {
      if (e.permission_mode !== 'plan') note = fastRoute(text, raw, model)
      void readModel($).then(m => (model = m)) // for the next message, in case /model changed
      void runHook($, e).catch(() => {}) // bookkeeping only: nothing waits for it
    } else {
      const out = await runHook($, e).catch(() => null)
      note = out?.hookSpecificOutput?.additionalContext ?? null
      if (out?.systemMessage) $.ui.toast(out.systemMessage)
    }
    await show($, raw)
    if (!/^\s*[<\/]/.test(text)) {
      const forced = /(?:^|\s)route:(haiku|sonnet|opus|fable|off)\b/i.exec(text)?.[1]?.toLowerCase() ?? (raw.pin && raw.pin !== 'none' ? raw.pin : null)
      const rules = { light: [], standard: [], heavy: [], ...raw.rules }
      const sorted = raw.enabled === false || e.permission_mode === 'plan' ? null : sortFor(text, { mode: raw.mode ?? 'auto', rules })
      const models = { ...MODELS, ...raw.models }
      const sent = forced ? `${title(forced)} (your pick)` : sorted ? `${title(String(models[sorted.tier as keyof typeof MODELS]))} for ${sorted.why}` : ''
      await update($, last, () => sent)
    }
    return note ? { ...below, additionalContext: [...(below.additionalContext ?? []), note] } : below
  }).catch((_$, e, next) => next(e)) // a broken band must never swallow a message

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!noted) {
      noted = true
      await noteDrawn($, e.surface)
    }
    if (e.props.hasSurvey) return next(e)
    const raw = (await readConfig($)) ?? {}
    const now = (await read($, settings)) ?? { enabled: raw.enabled !== false, pin: raw.pin ?? 'none', delegate: raw.delegate ?? 'big' }
    // Other mods share this slot: theirs stays below ours.
    const below = await next(e).catch(() => undefined)
    const sent = await read($, last)
    const { Box, Button, Text } = $.ui.resolve(e)
    const status = !now.enabled ? 'off' : sent || (now.pin === 'none' ? 'sorting by task' : `always ${title(String(now.pin))}`)

    const mine = (
      <Box gap="sm">
        <Text bold>AutoRoute</Text>
        <Text dimColor>{status}</Text>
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
