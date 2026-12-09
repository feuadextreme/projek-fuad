import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface SignalEvent {
  type: string;
  [key: string]: unknown;
}

interface Session {
  id: string;
  partnerId: string | null;
  lastSeen: number;
  inbox: SignalEvent[];
}

interface DramaTalkStore {
  sessions: Map<string, Session>;
  queue: string[];
}

const SESSION_TTL_MS = 20_000;
const ALLOWED_SIGNALS = new Set([
  'webrtc_offer',
  'webrtc_answer',
  'webrtc_ice_candidate',
  'chat_message',
  'end_call',
]);

const globalForDramaTalk = globalThis as typeof globalThis & {
  __dramatalkStore?: DramaTalkStore;
};

function getStore(): DramaTalkStore {
  if (!globalForDramaTalk.__dramatalkStore) {
    globalForDramaTalk.__dramatalkStore = {
      sessions: new Map<string, Session>(),
      queue: [],
    };
  }
  return globalForDramaTalk.__dramatalkStore;
}

function removeFromQueue(store: DramaTalkStore, clientId: string): void {
  store.queue = store.queue.filter((id) => id !== clientId);
}

function disconnectPartner(store: DramaTalkStore, session: Session): void {
  if (!session.partnerId) return;
  const partner = store.sessions.get(session.partnerId);
  if (partner && partner.partnerId === session.id) {
    partner.partnerId = null;
    partner.inbox.push({ type: 'call_ended', reason: 'partner_left' });
  }
  session.partnerId = null;
}

function pruneStaleSessions(store: DramaTalkStore, now: number): void {
  for (const [id, session] of store.sessions.entries()) {
    if (now - session.lastSeen > SESSION_TTL_MS) {
      removeFromQueue(store, id);
      disconnectPartner(store, session);
      store.sessions.delete(id);
    }
  }
  store.queue = store.queue.filter((id) => store.sessions.has(id));
}

function getOrCreateSession(store: DramaTalkStore, clientId: string, now: number): Session {
  let session = store.sessions.get(clientId);
  if (!session) {
    session = { id: clientId, partnerId: null, lastSeen: now, inbox: [] };
    store.sessions.set(clientId, session);
  } else {
    session.lastSeen = now;
  }
  return session;
}

/**
 * Handles DramaTalk matchmaking, WebRTC signaling, and chat over HTTPS polling.
 */
export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    const body = raw ? JSON.parse(raw) : null;
    const action = typeof body?.action === 'string' ? body.action : '';
    const clientId = typeof body?.clientId === 'string' ? body.clientId.trim() : '';

    if (!clientId || clientId.length > 100) {
      return NextResponse.json({ error: 'Invalid clientId' }, { status: 400 });
    }

    const now = Date.now();
    const store = getStore();
    pruneStaleSessions(store, now);

    if (action === 'find_match') {
      const session = getOrCreateSession(store, clientId, now);
      removeFromQueue(store, clientId);
      disconnectPartner(store, session);
      session.inbox = [];

      let partnerSession: Session | null = null;
      while (store.queue.length > 0) {
        const candidateId = store.queue.shift()!;
        if (candidateId === clientId) continue;
        const candidate = store.sessions.get(candidateId);
        if (candidate && !candidate.partnerId) {
          partnerSession = candidate;
          break;
        }
      }

      if (partnerSession) {
        session.partnerId = partnerSession.id;
        partnerSession.partnerId = clientId;
        partnerSession.inbox.push({
          type: 'matched',
          partnerId: clientId,
          initiator: false,
        });
        return NextResponse.json({
          ok: true,
          events: [{ type: 'matched', partnerId: partnerSession.id, initiator: true }],
        });
      }

      store.queue.push(clientId);
      return NextResponse.json({
        ok: true,
        events: [{ type: 'waiting' }],
      });
    }

    if (action === 'poll') {
      const session = getOrCreateSession(store, clientId, now);
      if (session.partnerId && !store.sessions.has(session.partnerId)) {
        session.partnerId = null;
        session.inbox.push({ type: 'call_ended', reason: 'partner_timeout' });
      }
      const events = session.inbox.splice(0, session.inbox.length);
      return NextResponse.json({ ok: true, events });
    }

    if (action === 'signal') {
      const target = typeof body?.target === 'string' ? body.target.trim() : '';
      const eventType = typeof body?.eventType === 'string' ? body.eventType : '';
      if (!target || !ALLOWED_SIGNALS.has(eventType)) {
        return NextResponse.json({ error: 'Invalid signal' }, { status: 400 });
      }

      const senderSession = store.sessions.get(clientId);
      if (senderSession) senderSession.lastSeen = now;

      const targetSession = store.sessions.get(target);
      if (targetSession) {
        if (eventType === 'end_call') {
          targetSession.inbox.push({ type: 'call_ended', sender: clientId });
          if (targetSession.partnerId === clientId) targetSession.partnerId = null;
          if (senderSession && senderSession.partnerId === target) senderSession.partnerId = null;
        } else {
          const payload = body?.payload && typeof body.payload === 'object' ? body.payload : {};
          targetSession.inbox.push({ type: eventType, sender: clientId, ...payload });
        }
      }

      return NextResponse.json({ ok: true });
    }

    if (action === 'leave') {
      removeFromQueue(store, clientId);
      const session = store.sessions.get(clientId);
      if (session) {
        disconnectPartner(store, session);
        store.sessions.delete(clientId);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('DramaTalk API Error:', error);
    return NextResponse.json({ error: 'DramaTalk signaling error' }, { status: 500 });
  }
}
