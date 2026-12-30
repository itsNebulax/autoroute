import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'autoroute', component: 'AbovePrompt', props: { hasSurvey: false } } as const

test('routing and the band', async ($, on) => {
  let file = '{"delegate":"tier"}'
  let ran: any = null
  on('env.get', () => ({ value: '/home/u' }))
  on('clock.now', () => ({ value: 1 }))
  let workers: any[] = []
  on('fs.list', (_, e: any) => ({ value: /[\\/]agents$/.test(e.path) ? workers : [{ name: 'autoroute-mkt', kind: 'dir' }, { name: 'autoroute-inline', kind: 'dir' }] as any }))
  on('fs.exists', (_, e: any) => ({ value: e.path.includes('autoroute-mkt') }))
  on('fs.read', () => ({ value: file }))
  let written = ''
  on('fs.write', (_, e: any) => {
    if (!e.path.endsWith('band-seen.json')) {
      file = e.text
      written = e.path
    }
    return { value: undefined }
  })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>other band</Text>
  })
  on('classic.UserPromptSubmit', () => ({}))
  on('session.id', () => ({ value: 's' }))
  on('session.model', () => ({ value: 'haiku' }))
  let hang = false
  let release: (() => void) | null = null
  const toasts: string[] = []
  on('ui.toast', (_, e: any) => {
    toasts.push(JSON.stringify(e))
    return { value: undefined } as any
  })
  on('process.run', async (_, e: any) => {
    ran = JSON.parse(e.init.stdin)
    if (hang) await new Promise<void>(done => (release = done))
    return { value: { exitCode: 0, stdout: '{"systemMessage":"a tip","hookSpecificOutput":{"additionalContext":"from node"}}', stderr: '' } as any }
  })

  const say = async (prompt: string, permission_mode = 'default') =>
    ((await $.classic.UserPromptSubmit({ prompt, permission_mode, session_id: 's', cwd: '/w' } as any)) as any).additionalContext?.[0]

  expect(await say('animate the door')).toMatch(/opus-worker/)
  // once a worker was started, Node can name it for a follow-up
  workers = [{ name: 'w1.json', kind: 'file' }]
  expect(await say('animate the door')).toBe('from node')
  workers = []
  // wrong values in a file edited by hand do not stop the routing
  file = '{"delegate":"tier","mode":"turbo","rules":{"heavy":null}}'
  expect(await say('animate the door')).toMatch(/opus-worker/)
  file = '{"delegate":"tier"}'
  expect(await say('animate the door', 'plan')).toBeUndefined()
  expect(await say('it is still broken')).toBe('from node')
  expect(await say('it is still broken', 'plan')).toBeUndefined()
  expect(ran.permission_mode).toBe('plan') // still told, for its records
  expect(await say('/autoroute:route animate the door')).toBe('from node')
  // a command's change applies from the next message
  file = '{"delegate":"tier","enabled":false}'
  expect(await say('animate the door')).toBeUndefined()
  // the default mode: a message Node has nothing to add to does not wait for it
  file = '{}'
  const before = toasts.length
  hang = true
  expect(await say('add a login page')).toBeUndefined()
  // its tip for the user still arrives, after the message has gone
  expect(toasts.length).toBe(before)
  hang = false
  release!()
  for (let i = 0; i < 2000 && toasts.length === before; i++) await Promise.resolve()
  expect(toasts[before]).toMatch(/a tip/)
  // a hard task is tried here first, so it does not wait either
  expect(await say('fix the race condition in save()')).toBeUndefined()
  file = '{"delegate":"tier"}'
  await say('animate the door')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as any)
    expect((await ui.find({ type: 'Text', text: /Opus/ }))?.text).toBe('Opus for 3D or animation')
    expect(await ui.find({ type: 'Text', text: /other band/ })).toBeDefined()
    await ui.press({ key: 'sonnet' })
    expect(JSON.parse(file).pin).toBe('sonnet')
    expect(written).toMatch(/autoroute-mkt/)
    await ui.press({ key: 'none' })
    await ui.unmount()
  }

  // the row names the session's model when nothing is handed over
  file = '{"delegate":"tier"}'
  await say('add a login page')
  for (let i = 0; i < 2000; i++) await Promise.resolve() // the row is updated after the message has gone
  const row = await $.ui.mount({ ...BAND, surface: 'desktop' } as any)
  expect((await row.find({ type: 'Text', text: /this session/ }))?.text).toBe('Haiku, this session')
  await row.unmount()

  // a config file that does not parse is never overwritten
  file = '{broken'
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as any)
  await ui.press({ key: 'sonnet' })
  expect(file).toBe('{broken')
  await ui.unmount()
})

test('an edit starts Node only while a worker runs', async ($, on) => {
  let active: any[] = []
  let answer: any = {}
  const sent: any[] = []
  let edits = 0
  on('env.get', () => ({ value: '/home/u' }))
  on('session.id', () => ({ value: 's' }))
  on('session.cwd', () => ({ value: '/w' }))
  on('fs.exists', () => ({ value: true }))
  on('fs.list', (_, e: any) => ({ value: /[\\/]active$/.test(e.path) ? active : ([{ name: 'autoroute-mkt', kind: 'dir' }] as any) }))
  on('process.run', (_, e: any) => {
    sent.push(JSON.parse(e.init.stdin))
    return { value: { exitCode: 0, stdout: JSON.stringify({ hookSpecificOutput: answer }), stderr: '' } as any }
  })
  on('tool.call', { tool: 'Edit' }, () => {
    edits++
    return { result: {} as any }
  })
  const edit = (agentId?: string) => $.tool.call({ tool: 'Edit', file_path: '/w/a.js', old_string: 'a', new_string: 'b', ...(agentId && { agentId }) } as any) as any

  await edit()
  expect(sent.length).toBe(0)
  expect(edits).toBe(1)

  active = [{ name: 'a1.json', kind: 'file' }]
  answer = { permissionDecision: 'deny', permissionDecisionReason: 'belongs to agent a1' }
  expect((await edit('a2')).deny).toMatch(/belongs to agent a1/)
  expect(edits).toBe(1)
  expect(sent[0].agent_id).toBe('a2')
  expect(sent[0].tool_input.file_path).toBe('/w/a.js')

  answer = { additionalContext: 'can collide' }
  expect((await edit()).context).toEqual(['can collide'])
  expect(edits).toBe(2)
})
