import { runCommand } from './commands.mjs';
import { loadConfig } from './config.mjs';
import * as router from './router.mjs';
import { Session, prune } from './state.mjs';

const SHELL = /^(Bash|PowerShell)$/;
const EDIT = /^(Edit|Write|NotebookEdit)$/;

/** Takes one hook event and returns the JSON to print, or null for no output. */
export function handle(input, dir) {
  const session = new Session(dir, input.session_id);
  const config = () => loadConfig(dir).config;
  switch (input.hook_event_name) {
    case 'SessionStart':
      // the in-app part finds this install's data folder by this mark
      session.put('meta', 'here', { ts: Date.now() });
      // Workers do not outlive the process they ran in.
      if (input.source === 'resume') for (const kind of ['active', 'pending', 'claims']) for (const r of session.list(kind)) session.drop(kind, r.key);
      if (input.model) session.put('meta', 'main', { ts: Date.now(), model: input.model });
      if (input.source === 'startup') prune(dir);
      return null;
    case 'PostModelSwitch':
      if (input.to_model) session.put('meta', 'main', { ts: Date.now(), model: input.to_model });
      return null;
    case 'UserPromptSubmit':
      return router.onPrompt(input, session, config());
    case 'UserPromptExpansion': {
      let text;
      try {
        text = runCommand(String(input.command_name).replace(/^autoroute:/, ''), input.command_args, dir, session);
      } catch (err) {
        text = `AutoRoute could not finish this command: ${err.message}`;
      }
      // Blocking the expansion shows the answer without spending a model request.
      return text && { decision: 'block', reason: text, hookSpecificOutput: { hookEventName: 'UserPromptExpansion', suppressOriginalPrompt: true } };
    }
    case 'PreToolUse':
      return input.tool_name === 'Agent' ? router.onAgentCall(input, session, config()) : router.onEdit(input, session);
    case 'PostToolUse':
      if (SHELL.test(input.tool_name)) return router.onCommand(input, session, config());
      if (EDIT.test(input.tool_name)) return router.onEdited(input, session, config());
      return input.tool_name === 'SubagentHandback' ? router.onHandback(input, session) : router.onAgentResult(input, session, config());
    case 'PostToolUseFailure':
      if (SHELL.test(input.tool_name)) return router.onCommand(input, session, config());
      return router.onLaunchFailed(input, session);
    case 'PermissionDenied':
      return router.onLaunchFailed(input, session);
    case 'SubagentStart':
      return router.onWorkerStart(input, session, config());
    case 'SubagentStop':
      return router.onWorkerStop(input, session);
    case 'StopFailure':
      return router.onStopFailure(input, session);
    default:
      return null;
  }
}
