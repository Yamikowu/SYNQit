import type { ChatContextTurn, ChatCurrentPractice, ChatPracticeSuccess, PracticeRequest } from '../../contracts';
import { validateStoredChat } from './validation';

export const CONVERSATION_KEY = 'synqit.practice.conversation.v1';
export const MAX_TURNS = 50;
export type ChatTurn = { response: ChatPracticeSuccess; defaults: PracticeRequest };
export type Conversation = { version: 1; turns: ChatTurn[]; draftText: string };
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

export function readConversation(): { conversation: Conversation; warning: string } {
  const empty: Conversation = { version: 1, turns: [], draftText: '' };
  try {
    const raw = localStorage.getItem(CONVERSATION_KEY);
    if (!raw) return { conversation: empty, warning: '' };
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 || !('turns' in value)
      || !Array.isArray(value.turns) || value.turns.length > MAX_TURNS || !('draftText' in value)
      || typeof value.draftText !== 'string' || value.draftText.length > 2000) throw new Error('Invalid saved conversation');
    const turns: ChatTurn[] = value.turns.map((turn: unknown) => {
      if (!turn || typeof turn !== 'object' || !('response' in turn) || !('defaults' in turn)) throw new Error('Invalid saved turn');
      return validateStoredChat(turn.response, turn.defaults);
    });
    return { conversation: { version: 1, turns, draftText: value.draftText }, warning: '' };
  } catch {
    return { conversation: empty, warning: '無法恢復本機對話；原資料保留未覆寫。按「新對話」後可重新保存。' };
  }
}

export function saveConversation(conversation: Conversation): boolean {
  try { localStorage.setItem(CONVERSATION_KEY, JSON.stringify(conversation)); return true; }
  catch { return false; }
}

/** Full history stays visible; bounded recent context plus the selected score goes to the model. */
export function chatContext(turns: ChatTurn[], selected: ChatPracticeSuccess | null) {
  let currentPractice: ChatCurrentPractice | undefined;
  let scoreOmitted = false;
  const recent = [...turns].reverse().map(turn => turn.response);
  const source = (selected?.request && selected.verification === 'passed' ? selected : undefined)
    ?? recent.find(turn => turn.request && turn.verification === 'passed')
    ?? (selected?.request && selected.verification === 'skipped' ? selected : undefined)
    ?? recent.find(turn => turn.request && turn.verification === 'skipped');
  if (source?.request) {
    currentPractice = { requestId: source.requestId, request: source.request, verification: source.verification,
      ...(source.candidateJson !== undefined ? { candidateJson: source.candidateJson } : {}) };
    if (bytes(currentPractice) > 9000) {
      delete currentPractice.candidateJson;
      scoreOmitted = true;
    }
  }
  const history: ChatContextTurn[] = [];
  for (const turn of [...turns].slice(-6).reverse()) {
    const entry = { requestId: turn.response.requestId, inputText: turn.response.inputText, reply: turn.response.reply };
    if (bytes({ history: [entry, ...history], currentPractice }) > 9000) break;
    history.unshift(entry);
  }
  return { history, ...(currentPractice ? { currentPractice } : {}), scoreOmitted };
}
