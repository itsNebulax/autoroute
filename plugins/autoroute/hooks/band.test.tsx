import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'autoroute', component: 'AbovePrompt', props: { hasSurvey: false } } as const

test('the band shows where a message goes and its buttons save the pick', async ($, on) => {
  let file = '{"delegate":"tier"}'
  on('env.get', () => ({ value: '/home/u' }))
  on('clock.now', () => ({ value: 1 }))
  on('fs.exists', () => ({ value: true }))
  on('fs.read', () => ({ value: file }))
  let drawn = ''
  on('fs.write', (_, e: any) => {
    if (e.path.endsWith('band-seen.json')) drawn = e.text
    else file = e.text
    return { value: undefined }
  })
  // Another mod's band shares the slot and must stay.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>other band</Text>
  })
  let sent: readonly string[] = []
  on('prompt.submit', (_, e) => {
    sent = e.context ?? []
    return { text: e.text }
  })
  on('session.id', () => ({ value: 's' }))
  on('session.cwd', () => ({ value: '/w' }))
  on('session.model', () => ({ value: 'haiku' }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '{"hookSpecificOutput":{"additionalContext":"from node"}}', stderr: '' } as any }))

  // Draws even when session.start never ran for this mod.
  const early = await $.ui.mount({ ...BAND, surface: 'desktop' } as any)
  expect(await early.find({ type: 'Button', key: 'opus' } as any)).toBeDefined()
  expect(await early.find({ type: 'Text', text: /other band/ })).toBeDefined()
  expect(JSON.parse(drawn).surface).toBe('desktop')
  await early.unmount()

  await $.prompt.submit({ text: 'animate the door' } as any)
  expect(sent[0]).toMatch(/opus-worker/)
  await $.prompt.submit({ text: 'it is still broken' } as any)
  expect(sent[0]).toBe('from node')
  await $.prompt.submit({ text: 'animate the door' } as any)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as any)
    expect((await ui.find({ type: 'Text', text: /Opus/ }))?.text).toBe('Opus for 3D or animation')
    await ui.press({ key: 'sonnet' })
    expect(JSON.parse(file).pin).toBe('sonnet')
    await ui.press({ key: 'none' })
    expect(JSON.parse(file).delegate).toBe('tier')
    await ui.unmount()
  }
})
