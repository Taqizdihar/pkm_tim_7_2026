import type { ChatMessage } from '../../types/index.ts';

export function reconcileTurn(previous: ChatMessage[], saved: ChatMessage[], requestId: string) {
  const ids = new Set(saved.map(message => message.id));
  const overlap = previous.findIndex(message => ids.has(message.id));
  const older = overlap < 0 ? [] : previous.slice(0, overlap).filter(message =>
    !message.delivery && message.request?.client_request_id !== requestId && !ids.has(message.id));
  return [...older, ...saved];
}
