import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../plugins/autoroute/lib/handle.mjs';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const plugin = path.join(root, 'plugins', 'autoroute');

/** A fresh data folder with a space in its path, removed after the test. */
export function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto route '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Payload shapes below were captured from Claude Code 2.1.345.
  const payload = (event, fields) => ({ session_id: 's1', cwd: dir, prompt_id: 'p1', permission_mode: 'default', hook_event_name: event, ...fields });
  /** In-process: the same code path without the cost of starting Node. */
  const direct = async (event, fields = {}) => {
    const json = handle(structuredClone(payload(event, fields)), dir) || null;
    return { code: 0, out: json ? JSON.stringify(json) : '', json };
  };
  /** A real hook process, for entry point and race tests. */
  const spawned = (event, fields = {}, env = {}) =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(plugin, 'scripts', 'hook.mjs')], {
        env: { ...process.env, CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '', CLAUDE_PLUGIN_DATA: dir, ...env },
      });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, out, json: out ? JSON.parse(out) : null }));
      child.stdin.end(typeof fields === 'string' ? fields : JSON.stringify(payload(event, fields)));
    });
  let hook = direct;
  let n = 0;
  const api = {
    dir,
    hook: (...args) => hook(...args),
    useProcesses: () => (hook = spawned),
    prompt: (prompt, extra) => hook('UserPromptSubmit', { prompt, ...extra }),
    command: async (name, args = '') => (await hook('UserPromptExpansion', { expansion_type: 'slash_command', command_name: `autoroute:${name}`, command_args: args })).json?.reason,
    call: (worker, prompt, extra = {}) => {
      const tool_use_id = extra.tool_use_id ?? `toolu_${++n}`;
      const tool_input = { description: 'd', prompt, subagent_type: `autoroute:${worker}`, ...extra.tool_input };
      return hook('PreToolUse', { tool_name: 'Agent', model: 'claude-opus-5-6', ...extra, tool_use_id, tool_input }).then((r) => ({ ...r, tool_use_id, tool_input, denied: r.json?.hookSpecificOutput?.permissionDecisionReason }));
    },
    launched: (call, agentId, resolvedModel = 'claude-haiku-5-5') =>
      hook('PostToolUse', { tool_name: 'Agent', tool_use_id: call.tool_use_id, tool_input: call.tool_input, tool_response: { isAsync: true, status: 'async_launched', agentId, resolvedModel } }),
    start: (agent_id, worker) => hook('SubagentStart', { agent_id, agent_type: `autoroute:${worker}` }),
    stop: (agent_id, worker, last_assistant_message, extra) => hook('SubagentStop', { agent_id, agent_type: `autoroute:${worker}`, last_assistant_message, ...extra }),
    /** Runs one worker from launch to report. */
    run: async (worker, prompt, id, report) => {
      const call = await api.call(worker, prompt);
      if (call.denied) throw new Error(call.denied);
      await api.start(id, worker);
      await api.launched(call, id);
      await api.stop(id, worker, report);
      return call;
    },
    ctx: (r) => r.json?.hookSpecificOutput?.additionalContext ?? '',
  };
  return api;
}
