/**
 * Two facts about requests that come from a model or an agent. `agentCalling` is true while a tool call from an agent
 * is being served, so the desktop app can ask before it runs code (audit F-0152). `userMessageSerial` goes up with each
 * message the user sends, so a model cannot approve its own paid step in the same turn (audit F-0399).
 */
let active = 0;
let messages = 0;

export const agentCalling = (): boolean => active > 0;
export const withAgentCall = async <T>(work: () => Promise<T> | T): Promise<T> => {
  active += 1;
  try { return await work(); } finally { active -= 1; }
};

export const noteUserMessage = (): void => { messages += 1; };
export const userMessageSerial = (): number => messages;

/** A model may approve only after the user has said something since the step asked for approval. */
export const modelMayApprove = (askedAt: number | null, now: number = messages): boolean => askedAt !== null && now > askedAt;
