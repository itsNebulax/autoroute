import { expect, test } from 'claude-code/testing'

/** The band over a config text, a session model and a list of worker records, all changeable. */
function fake(on: any) {
  const s = { file: '{"delegate":"tier"}', model: 'haiku', workers: [] as any[], runs: 0 }
  on('env.get', () => ({ value: '/home/u' }))
  on('session.id', () => ({ value: 's' }))
  on('session.model', () => ({ value: s.model }))
  on('fs.exists', () => ({ value: true }))
  on('fs.list', (_: any, e: any) => ({ value: e.path.endsWith('agents') ? s.workers : [{ name: 'autoroute-inline', kind: 'dir' }] }))
  on('fs.read', () => ({ value: s.file }))
  on('classic.UserPromptSubmit', () => ({}))
  on('process.run', () => {
    s.runs++
    return { value: { exitCode: 0, stdout: '{"hookSpecificOutput":{"additionalContext":"from node"}}', stderr: '' } }
  })
  return s
}

const say = async ($: any, prompt: string) =>
  (await $.classic.UserPromptSubmit({ prompt, permission_mode: 'default', session_id: 's', cwd: '/w' })).additionalContext?.[0]

test('a task notification starts Node only once a worker exists', async ($, on) => {
  const s = fake(on)
  const note = '<task-notification><task-id>b1</task-id><status>completed</status></task-notification>'
  expect(await say($, note)).toBeUndefined()
  expect(s.runs).toBe(0)
  s.workers = [{ name: 'w1.json', kind: 'file' }]
  expect(await say($, note)).toBe('from node')
  expect(s.runs).toBe(1)
})

test('a config file that starts with a byte order mark is still read', async ($, on) => {
  const s = fake(on)
  s.file = '\u{FEFF}{"delegate":"tier","enabled":false}'
  // switched off in the file, so not even a failed fix waits for Node
  expect(await say($, 'it is still broken')).toBeUndefined()
})

test('the first message after /model is sorted for the new model', async ($, on) => {
  const s = fake(on)
  s.model = 'opus'
  await say($, 'add a login page')
  for (let i = 0; i < 2000; i++) await Promise.resolve() // let the first message finish with the old model
  s.model = 'haiku'
  expect(await say($, 'animate the door')).toMatch(/opus-worker/)
})

const settle = async () => {
  for (let i = 0; i < 2000; i++) await Promise.resolve()
}

test('a hand-over can be rated, in shadow mode too', async ($, on) => {
  const s = fake(on)
  on('clock.now', () => ({ value: 1 }))
  on('tool.call', { tool: 'Agent' }, () => ({ result: {} as any }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>other band</Text>
  })
  on('fs.write', (_: any, e: any) => {
    if (e.path.endsWith('config.json')) s.file = e.text
    return { value: undefined }
  })
  const row = async () => {
    await settle()
    return $.ui.mount({ plugin: 'autoroute', component: 'AbovePrompt', props: { hasSurvey: false }, surface: 'desktop' } as any)
  }

  await say($, 'add a login page')
  let ui = await row()
  expect(await ui.find({ key: 'bad' })).toBeUndefined()
  await ui.unmount()

  await say($, 'animate the door')
  ui = await row()
  expect(await ui.find({ key: 'bad' })).toBeUndefined() // Claude may still do it itself
  await ui.unmount()
  await $.tool.call({ tool: 'Agent', description: 'd', prompt: 'p', subagent_type: 'autoroute:opus-worker' } as any)
  ui = await row()
  await ui.press({ key: 'bad' })
  expect(JSON.parse(s.file)).toEqual({ delegate: 'tier', feedback: { large: 0, visual: 1 } })
  expect(await ui.find({ key: 'bad' })).toBeUndefined()
  await ui.unmount()

  s.file = '{"shadow":true,"feedback":{"large":2}}'
  s.model = 'opus'
  expect(await say($, 'add tests to every module in src')).toBeUndefined()
  ui = await row()
  expect((await ui.find({ type: 'Text', text: /shadow/ }))?.text).toBe('Opus, this session (shadow: Haiku for a large job)')
  await ui.press({ key: 'good' })
  expect(JSON.parse(s.file).feedback).toEqual({ large: 1, visual: 0 })
  await ui.unmount()
})
