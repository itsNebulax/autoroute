import type { Settings } from '../types'
export function fastRoute(prompt: string, raw: object, main: string | null, planning?: boolean): { wait: boolean; note: string | null; task: boolean | null }
export function whoDoes(note: string | null, main: string | null): string
export function sanitize(raw: unknown): Settings
