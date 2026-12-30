import type { Settings } from '../types'
type Kind = 'large' | 'visual'
export function fastRoute(prompt: string, raw: object, main: string | null, planning?: boolean): { wait: boolean; note: string | null; task: boolean | null; kind?: Kind | null; would?: string | null }
export function whoDoes(note: string | null, main: string | null): string
export function sanitize(raw: unknown): Settings
export function rated(count: number, good: boolean): number
