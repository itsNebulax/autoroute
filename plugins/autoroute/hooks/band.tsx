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

// The same file the /autoroute commands write. Its folder name depends on how the plugin was installed.
async function configFile($: EngineInterface) {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
  const data = `${(await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${home}/.claude`}/plugins/data`
  const installed = `${data}/autoroute-itsNebulax/config.json`
  return (await $.fs.exists(installed)) ? installed : `${data}/autoroute-inline/config.json`
}

async function readConfig($: EngineInterface): Promise<Record<string, any>> {
  try {
    return JSON.parse(String(await $.fs.read(await configFile($))))
  } catch {
    return {} // no file yet: defaults
  }
}

// Starting Node costs about 0.2 s, so only prompts that need stored state wait for it.
async function runHook($: EngineInterface, prompt: string) {
  const path = `${$.plugin.root}/scripts/hook.mjs`
  const data = (await configFile($)).replace(/\/config\.json$/, '')
  const stdin = JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: await $.session.id(), cwd: await $.session.cwd(), prompt })
  const ran = await $.process.run(['node', path], { stdin, env: { CLAUDE_PLUGIN_DATA: data } })
  return ran.stdout ? JSON.parse(ran.stdout) : null
}

async function show($: EngineInterface, raw: Record<string, any>) {
  const next: Settings = { enabled: raw.enabled !== false, pin: raw.pin ?? 'none', delegate: raw.delegate ?? 'big' }
  await update($, settings, () => next)
}

async function change($: EngineInterface, patch: Partial<Settings>) {
  const raw = { ...(await readConfig($)), ...patch }
  await $.fs.write(await configFile($), `${JSON.stringify(raw, null, 2)}\n`)
  await show($, raw)
}

// One note per load saying the app asked for the row, so "no bar" can be told apart from "never drawn".
async function noteDrawn($: EngineInterface, surface: string) {
  try {
    const file = (await configFile($)).replace(/config\.json$/, 'band-seen.json')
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
  let config: Record<string, any> | null = null // read ahead, so sorting waits on nothing
  on('session.start', async ($, e, next) => {
    config = await readConfig($)
    await show($, config)
    model = await readModel($)
    fastRoute('animate the door', config, null) // the first run of the sorter is the slow one: spend it here
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const raw = config ?? (await readConfig($))
    let note: string | null = null
    if (e.command) return next(e)
    if (isFast(e.text, raw)) {
      note = fastRoute(e.text, raw, model)
      void readModel($).then(m => (model = m)) // for the next message, in case /model changed
      void runHook($, e.text).catch(() => {}) // bookkeeping only: nothing waits for it
    } else {
      const out = await runHook($, e.text).catch(() => null)
      note = out?.hookSpecificOutput?.additionalContext ?? null
      if (out?.systemMessage) $.ui.toast(out.systemMessage)
    }
    // refresh for the next message, and the row's text
    void readConfig($).then(async fresh => { config = fresh; await show($, fresh) })
    if (!e.text.startsWith('/')) {
      const forced = /(?:^|\s)route:(haiku|sonnet|opus|fable|off)\b/i.exec(e.text)?.[1]?.toLowerCase() ?? (raw.pin && raw.pin !== 'none' ? raw.pin : null)
      const rules = { light: [], standard: [], heavy: [], ...raw.rules }
      const sorted = sortFor(e.text, { mode: raw.mode ?? 'auto', rules })
      const models = { ...MODELS, ...raw.models }
      const text = forced ? `${title(forced)} (your pick)` : sorted ? `${title(String(models[sorted.tier as keyof typeof MODELS]))} for ${sorted.why}` : ''
      await update($, last, () => text)
    }
    return next(note ? { ...e, context: [...(e.context ?? []), note] } : e)
  }).catch((_$, e, next) => next(e)) // a broken band must never swallow a message

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!noted) {
      noted = true
      await noteDrawn($, e.surface)
    }
    if (e.props.hasSurvey) return next(e)
    const raw = await readConfig($)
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
            onPress={async () => { await change($, { pin: model, enabled: true }); config = await readConfig($) }}
          />
        ))}
        <Button key="power" label={now.enabled ? 'Off' : 'On'} onPress={async () => { await change($, { enabled: !now.enabled }); config = await readConfig($) }} />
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
