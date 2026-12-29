import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'autoroute', component: 'AbovePrompt', props: { hasSurvey: false } } as const

test('routing and the band', async ($, on) => {
  let file = '{"delegate":"tier"}'
  let ran: any = null
  on('env.get', () => ({ value: '/home/u' }))
  on('clock.now', () => ({ value: 1 }))
  on('fs.list', () => ({ value: [{ name: 'autoroute-mkt', kind: 'dir' }, { name: 'autoroute-inline', kind: 'dir' }] as any }))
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
  on('process.run', (_, e: any) => {
    ran = JSON.parse(e.init.stdin)
    return { value: { exitCode: 0, stdout: '{"hookSpecificOutput":{"additionalContext":"from node"}}', stderr: '' } as any }
  })

  const say = async (prompt: string, permission_mode = 'default') =>
    ((await $.classic.UserPromptSubmit({ prompt, permission_mode, session_id: 's', cwd: '/w' } as any)) as any).additionalContext?.[0]

  expect(await say('animate the door')).toMatch(/opus-worker/)
  expect(await say('animate the door', 'plan')).toBeUndefined()
  expect(await say('it is still broken', 'plan')).toBe('from node')
  expect(ran.permission_mode).toBe('plan') // the hook itself stays silent in plan mode
  expect(await say('/autoroute:route animate the door')).toBe('from node')
  // a command's change applies from the next message
  file = '{"delegate":"tier","enabled":false}'
  expect(await say('animate the door')).toBe('from node')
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

  // a config file that does not parse is never overwritten
  file = '{broken'
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as any)
  await ui.press({ key: 'sonnet' })
  expect(file).toBe('{broken')
  await ui.unmount()
})
