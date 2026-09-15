// Session / Context Manager — lưu trạng thái hội thoại + lịch trình hiện tại.
// KHÔNG dùng LLM. In-memory cho bản demo; thay bằng Redis/DB session nếu cần scale.

export interface SessionState {
  sessionId: string;
  currentItineraryId?: string;
  lastExtractedRequest?: unknown;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}

const sessions = new Map<string, SessionState>();

export function getOrCreateSession(sessionId: string): SessionState {
  let session = sessions.get(sessionId);
  if (!session) {
    session = { sessionId, history: [] };
    sessions.set(sessionId, session);
  }
  return session;
}

export function updateSession(sessionId: string, patch: Partial<SessionState>): SessionState {
  const session = getOrCreateSession(sessionId);
  Object.assign(session, patch);
  return session;
}

export function appendHistory(
  sessionId: string,
  message: { role: "user" | "assistant"; content: string }
): void {
  const session = getOrCreateSession(sessionId);
  session.history.push(message);
}
