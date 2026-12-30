export type Settings = { enabled: boolean; pin: string; delegate: string; shadow: boolean; feedback: { large: number; visual: number } }

declare module 'claude-code' {
  interface PluginState {
    autoroute: { settings: Settings | null; last: string; rate: '' | 'large' | 'visual' }
  }
}
