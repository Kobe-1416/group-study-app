import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';

export default function SessionDetail() {
  const { groupId, sessionId } = useParams();
  const { user } = useAuth();
  const [session, setSession] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [groupRole, setGroupRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [list, p, g] = await Promise.all([
        api.get(`/api/groups/${groupId}/sessions`),
        api.get(`/api/sessions/${sessionId}/participants`),
        api.get(`/api/groups/${groupId}`),
      ]);
      const found = (list.sessions ?? []).find((s) => s.id === sessionId) ?? null;
      setSession(found);
      setParticipants(p.participants ?? []);
      setGroupRole(g.group?.myRole ?? null);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [groupId, sessionId]);

  useEffect(() => { load(); }, [load]);

  const iAmParticipant = participants.some((p) => (p.user_id ?? p.id) === user?.id);
  const isCreator = session?.created_by === user?.id;
  const isOwner = groupRole === 'owner';
  const canEnd = session?.status === 'active' && (isCreator || isOwner);

  async function action(fn) {
    setBusy(true); setError('');
    try { await fn(); await load(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="min-h-screen bg-slate-900 text-slate-400 p-8">Loading…</div>;
  if (!session) return <div className="min-h-screen bg-slate-900 text-slate-400 p-8">Session not found</div>;

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-800 px-6 py-4 flex justify-between items-center">
        <Link to={`/groups/${groupId}`} className="text-slate-400 hover:text-white">← Group</Link>
        <span className="text-sm text-slate-400">{user?.display_name}</span>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-6">
        {error && <div className="p-3 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">{error}</div>}

        <div>
          <h1 className="text-2xl font-bold">{session.title}</h1>
          <p className="text-xs text-slate-500 mt-1">
            Status: <span className={session.status === 'active' ? 'text-emerald-400' : 'text-slate-400'}>{session.status}</span>
            {' · '}Started: {new Date(session.started_at).toLocaleString()}
            {session.ended_at && <> · Ended: {new Date(session.ended_at).toLocaleString()}</>}
          </p>
        </div>

        {session.status === 'active' && (
          <div className="flex gap-2">
            {iAmParticipant ? (
              <button
                disabled={busy}
                onClick={() => action(() => api.post(`/api/sessions/${sessionId}/leave`))}
                className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 font-semibold disabled:opacity-50"
              >Leave session</button>
            ) : (
              <button
                disabled={busy}
                onClick={() => action(() => api.post(`/api/sessions/${sessionId}/join`))}
                className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 font-semibold disabled:opacity-50"
              >Join session</button>
            )}
            {canEnd && (
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm('End this session for everyone?')) {
                    action(() => api.post(`/api/sessions/${sessionId}/end`));
                  }
                }}
                className="px-4 py-2 rounded bg-red-600 hover:bg-red-500 font-semibold disabled:opacity-50"
              >End session</button>
            )}
          </div>
        )}

        <div className="bg-slate-800 p-4 rounded-lg">
          <h2 className="font-semibold mb-3">Active participants ({participants.length})</h2>
          {participants.length === 0 ? (
            <p className="text-slate-500 text-sm">No one currently participating.</p>
          ) : (
            <ul className="divide-y divide-slate-700">
              {participants.map((p) => (
                <li key={p.user_id ?? p.id} className="py-2 text-sm">
                  {p.display_name}
                  {(p.user_id ?? p.id) === user?.id && <span className="text-slate-500"> (you)</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
          <SessionDocuments
            groupId={groupId}
            sessionId={sessionId}
            onError={setError}
          />
          <SessionChat sessionId={sessionId} />
      </main>
    </div>
  );
}

function SessionDocuments({ groupId, sessionId, onError }) {
  const [attached, setAttached] = useState([]);
  const [available, setAvailable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [a, g] = await Promise.all([
        api.get(`/api/sessions/${sessionId}/documents`),
        api.get(`/api/groups/${groupId}/documents`),
      ]);
      const attachedList = a.documents ?? [];
      const groupList = g.documents ?? [];
      const attachedIds = new Set(attachedList.map((d) => d.id));
      setAttached(attachedList);
      setAvailable(groupList.filter((d) => !attachedIds.has(d.id)));
    } catch (err) { onError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [sessionId, groupId]);

  async function attach() {
    if (!pick) return;
    setBusy(true); onError('');
    try {
      await api.post(`/api/sessions/${sessionId}/documents/${pick}`);
      setPick('');
      await load();
    } catch (err) { onError(err.message); }
    finally { setBusy(false); }
  }

  async function detach(docId) {
    setBusy(true); onError('');
    try {
      await api.del(`/api/sessions/${sessionId}/documents/${docId}`);
      await load();
    } catch (err) { onError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="bg-slate-800 p-4 rounded-lg space-y-3">
      <h2 className="font-semibold">Session documents</h2>

      <div className="flex gap-2">
        <select
          value={pick} onChange={(e) => setPick(e.target.value)}
          className="flex-1 px-3 py-2 rounded bg-slate-700 border border-slate-600 text-sm"
        >
          <option value="">Attach a group document…</option>
          {available.map((d) => (
            <option key={d.id} value={d.id}>{d.title}</option>
          ))}
        </select>
        <button
          disabled={busy || !pick}
          onClick={attach}
          className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-50 text-sm"
        >Attach</button>
      </div>

      {loading ? (
        <p className="text-slate-500 text-sm">Loading…</p>
      ) : attached.length === 0 ? (
        <p className="text-slate-500 text-sm">No documents attached to this session.</p>
      ) : (
        <ul className="divide-y divide-slate-700">
          {attached.map((d) => (
            <li key={d.id} className="py-2 flex justify-between items-center text-sm">
              <div>
                <div className="font-medium">{d.title}</div>
                <div className="text-xs text-slate-500">{d.original_filename}</div>
              </div>
              <div className="flex gap-2">
                <a
                  href={`/api/documents/${d.id}/file`}
                  target="_blank" rel="noreferrer"
                  className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600"
                >Open</a>
                <button
                  disabled={busy}
                  onClick={() => detach(d.id)}
                  className="px-3 py-1.5 rounded bg-red-700 hover:bg-red-600 disabled:opacity-50"
                >Detach</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SessionChat({ sessionId }) {
  const { user } = useAuth();
  const socket = useSocket();
  const [messages, setMessages] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  async function loadInitial() {
    setLoading(true); setError('');
    try {
      const data = await api.get(`/api/sessions/${sessionId}/messages?limit=50`);
      // Server returns newest-first; display oldest-first
      setMessages([...(data.messages ?? [])].reverse());
      setNextCursor(data.nextCursor ?? null);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  async function loadOlder() {
    if (!nextCursor) return;
    try {
      const data = await api.get(`/api/sessions/${sessionId}/messages?limit=50&before=${nextCursor}`);
      const older = [...(data.messages ?? [])].reverse();
      setMessages((prev) => [...older, ...prev]);
      setNextCursor(data.nextCursor ?? null);
    } catch (err) { setError(err.message); }
  }

  useEffect(() => { loadInitial(); }, [sessionId]);

  useEffect(() => {
    if (!socket) return;
    const onMsg = (payload) => {
      const m = payload.message;
      if (!m || m.session_id !== sessionId) return;
      setMessages((prev) => {
        if (prev.some((x) => x.id === m.id)) return prev;
        return [...prev, m];
      });
    };
    socket.on('message:created', onMsg);
    socket.emit('session:join', sessionId, (ack) => {
      if (ack?.error) setError(`Socket join failed: ${ack.error}`);
    });
    return () => {
      socket.off('message:created', onMsg);
      socket.emit('session:leave', sessionId);
    };
  }, [socket, sessionId]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true); setError('');
    try {
      await api.post(`/api/sessions/${sessionId}/messages`, { kind: 'chat', body });
      setBody('');
    } catch (err) { setError(err.message); }
    finally { setSending(false); }
  }

  return (
    <div className="bg-slate-800 p-4 rounded-lg space-y-3">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold">Chat</h2>
        {nextCursor && (
          <button onClick={loadOlder} className="text-xs text-indigo-400 hover:underline">
            Load older
          </button>
        )}
      </div>

      {error && <p className="text-red-400 text-sm">{error}</p>}

      <div
        ref={listRef}
        className="h-72 overflow-y-auto space-y-2 pr-1 border border-slate-700 rounded p-2"
      >
        {loading ? (
          <p className="text-slate-500 text-sm">Loading…</p>
        ) : messages.length === 0 ? (
          <p className="text-slate-500 text-sm">No messages yet.</p>
        ) : messages.map((m) => (
          <div key={m.id} className="text-sm">
            <span className="text-slate-400">{m.author_name}</span>
            {(m.author_id === user?.id) && <span className="text-slate-600"> (you)</span>}
            <span className="text-slate-600 text-xs ml-2">
              {new Date(m.created_at).toLocaleTimeString()}
            </span>
            <div className="text-slate-100">{m.body}</div>
          </div>
        ))}
      </div>

      <form onSubmit={send} className="flex gap-2">
        <input
          value={body} onChange={(e) => setBody(e.target.value)}
          placeholder="Type a message…" maxLength={5000}
          className="flex-1 px-3 py-2 rounded bg-slate-700 border border-slate-600 text-sm"
        />
        <button
          disabled={sending || !body.trim()}
          className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-50 text-sm"
        >{sending ? 'Sending…' : 'Send'}</button>
      </form>
    </div>
  );
}