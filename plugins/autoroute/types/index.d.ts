export type Settings = { enabled: boolean; pin: string; delegate: string }

declare module 'claude-code' {
  interface PluginState {
    autoroute: { settings: Settings | null; last: string }
  }
}
