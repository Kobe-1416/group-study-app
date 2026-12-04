import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';


export default function SessionDetail() {
  const { groupId, sessionId } = useParams();
  const { user } = useAuth();
  const socket = useSocket();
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

  useEffect(() => {
    if (!socket) return;
    const onEnded = (payload) => {
      if (payload?.sessionId === sessionId) load();
    };
    const onLeft = (payload) => {
      if (payload?.sessionId === sessionId) load();
    };
    socket.on('session:ended', onEnded);
    socket.on('session:left', onLeft);
    return () => {
      socket.off('session:ended', onEnded);
      socket.off('session:left', onLeft);
    };
  }, [socket, sessionId, load]);

  useEffect(() => {
    if (!socket) return;
    const onUpdate = async (payload) => {
      if (payload?.sessionId !== sessionId) return;
      try {
        const p = await api.get(`/api/sessions/${sessionId}/participants`);
        setParticipants(p.participants ?? []);
      } catch { /* ignore */ }
    };
    socket.on('session:participant_update', onUpdate);
    return () => socket.off('session:participant_update', onUpdate);
  }, [socket, sessionId]);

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
          <SessionChat
            sessionId={sessionId}
            isActive={session.status === 'active'}
            isParticipant={iAmParticipant}
          />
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
  const socket = useSocket();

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

  useEffect(() => {
    if (!socket) return;
    const onDoc = (payload) => {
      if (payload?.sessionId !== sessionId) return;
      load();
    };
    socket.on('session:document_update', onDoc);
    return () => socket.off('session:document_update', onDoc);
  }, [socket, sessionId]);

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
            <li key={d.id} className="py-3">
              <div className="flex justify-between items-center text-sm">
                <div>
                  <div className="font-medium">{d.title}</div>
                  <div className="text-xs text-slate-500">{d.original_filename}</div>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`${import.meta.env.VITE_API_URL || ''}/api/documents/${d.id}/file`}
                    target="_blank" rel="noreferrer"
                    className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600"
                  >Open</a>
                  <button
                    disabled={busy}
                    onClick={() => detach(d.id)}
                    className="px-3 py-1.5 rounded bg-red-700 hover:bg-red-600 disabled:opacity-50"
                  >Detach</button>
                </div>
              </div>
              <DocProgress sessionId={sessionId} documentId={d.id} totalPages={d.page_count} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SessionChat({ sessionId, isActive, isParticipant }) {
  const { user } = useAuth();
  const socket = useSocket();
  const [messages, setMessages] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState('chat'); // 'chat' | 'question'
  const [qDocId, setQDocId] = useState('');
  const [qPage, setQPage] = useState('');
  const [replyTo, setReplyTo] = useState(null); // { id, body, author_name }
  const listRef = useRef(null);

  async function loadInitial() {
    setLoading(true); setError('');
    try {
      const data = await api.get(`/api/sessions/${sessionId}/messages?limit=50`);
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
    const reloadDocs = () => {
      api.get(`/api/sessions/${sessionId}/documents`)
        .then((d) => setDocs(d.documents ?? []))
        .catch(() => {});
    };
    socket.on('session:document_update', reloadDocs);
    return () => socket.off('session:document_update', reloadDocs);
  }, [socket, sessionId]);

  useEffect(() => {
    if (!socket) return;
    const onMsg = (payload) => {
      const m = payload.message;
      if (!m || m.session_id !== sessionId) return;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    };
    socket.on('message:created', onMsg);

    const shouldJoin = isActive && isParticipant;
    if (shouldJoin) {
      socket.emit('session:join', sessionId, (ack) => {
        if (ack?.error) setError(`Socket join failed: ${ack.error}`);
      });
    }

    return () => {
      socket.off('message:created', onMsg);
      if (shouldJoin) socket.emit('session:leave', sessionId);
    };
  }, [socket, sessionId, isActive, isParticipant]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length]);

  function startReply(m) {
    setReplyTo({ id: m.id, body: m.body, author_name: m.author_name });
  }

  function cancelReply() {
    setReplyTo(null);
  }

  async function send(e) {
    e.preventDefault();
    if (!body.trim()) return;

    let payload;
    if (replyTo) {
      payload = { kind: 'answer', body, replyToMessageId: replyTo.id };
    } else if (mode === 'question') {
      const n = Number(qPage);
      if (!qDocId) { setError('Pick a document'); return; }
      if (!Number.isInteger(n) || n < 1) { setError('Page must be a positive integer'); return; }
      payload = { kind: 'question', body, documentId: qDocId, pageNumber: n };
    } else {
      payload = { kind: 'chat', body };
    }

    setSending(true); setError('');
    try {
      await api.post(`/api/sessions/${sessionId}/messages`, payload);
      setBody('');
      if (replyTo) setReplyTo(null);
    } catch (err) { setError(err.message); }
    finally { setSending(false); }
  }

  function docTitle(m) {
    return m.document_title ?? docs.find((d) => d.id === m.document_id)?.title ?? 'document';
  }

  function parentOf(m) {
    return m.reply_to_message_id
      ? messages.find((x) => x.id === m.reply_to_message_id) ?? null
      : null;
  }

  const placeholder = replyTo
    ? 'Write your answer…'
    : mode === 'question'
    ? 'Ask a question…'
    : 'Type a message…';

  const questionDisabled = !replyTo && mode === 'question' && docs.length === 0;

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
        ) : messages.map((m) => {
          const parent = m.kind === 'answer' ? parentOf(m) : null;
          return (
            <div
              key={m.id}
              className={m.kind === 'answer' ? 'ml-4 pl-2 border-l-2 border-indigo-700' : ''}
            >
              <div className="text-sm">
                <span className="text-slate-400">{m.author_name}</span>
                {m.author_id === user?.id && <span className="text-slate-600"> (you)</span>}
                {m.kind === 'question' && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-900/40 text-amber-300 text-xs">
                    Q · {docTitle(m)} p.{m.page_number}
                  </span>
                )}
                {m.kind === 'answer' && (
                  <span className="ml-2 text-xs text-slate-500">
                    ↳ {parent ? `reply to ${parent.author_name}` : 'answer'}
                  </span>
                )}
                <span className="text-slate-600 text-xs ml-2">
                  {new Date(m.created_at).toLocaleTimeString()}
                </span>
              </div>
              <div className="text-slate-100">{m.body}</div>
              {m.kind === 'question' && !replyTo && (
                <button
                  onClick={() => startReply(m)}
                  className="text-xs text-indigo-400 hover:underline mt-0.5"
                >Reply</button>
              )}
            </div>
          );
        })}
      </div>

      {replyTo && (
        <div className="flex items-center justify-between text-xs bg-slate-700/50 px-2 py-1 rounded">
          <span className="text-slate-300 truncate">
            Replying to <b>{replyTo.author_name}</b>: {replyTo.body.slice(0, 60)}
            {replyTo.body.length > 60 && '…'}
          </span>
          <button onClick={cancelReply} className="text-slate-400 hover:text-white ml-2">✕</button>
        </div>
      )}

      <form onSubmit={send} className="space-y-2">
        {!replyTo && (
          <div className="flex gap-2">
            <select
              value={mode} onChange={(e) => setMode(e.target.value)}
              className="px-2 py-1.5 rounded bg-slate-700 border border-slate-600 text-xs"
            >
              <option value="chat">Chat</option>
              <option value="question">Question</option>
            </select>

            {mode === 'question' && (
              <>
                {docs.length === 0 ? (
                  <span className="text-xs text-amber-400 self-center">
                    No documents attached — attach one first
                  </span>
                ) : (
                  <>
                    <select
                      value={qDocId} onChange={(e) => setQDocId(e.target.value)}
                      className="flex-1 px-2 py-1.5 rounded bg-slate-700 border border-slate-600 text-xs"
                    >
                      <option value="">Pick document…</option>
                      {docs.map((d) => (
                        <option key={d.id} value={d.id}>{d.title}</option>
                      ))}
                    </select>
                    <input
                      type="number" min="1" value={qPage} onChange={(e) => setQPage(e.target.value)}
                      placeholder="Page"
                      className="w-20 px-2 py-1.5 rounded bg-slate-700 border border-slate-600 text-xs"
                    />
                  </>
                )}
              </>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <input
            value={body} onChange={(e) => setBody(e.target.value)}
            placeholder={placeholder} maxLength={5000}
            className="flex-1 px-3 py-2 rounded bg-slate-700 border border-slate-600 text-sm"
          />
          <button
            disabled={sending || !body.trim() || questionDisabled}
            className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-50 text-sm"
          >{sending ? 'Sending…' : 'Send'}</button>
        </div>
      </form>
    </div>
  );
}

function DocProgress({ sessionId, documentId, totalPages }) {
  const { user } = useAuth();
  const socket = useSocket();
  const [mine, setMine] = useState(null);
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true); setError('');
    try {
      const [m, a] = await Promise.all([
        api.get(`/api/sessions/${sessionId}/documents/${documentId}/progress`),
        api.get(`/api/sessions/${sessionId}/documents/${documentId}/progress/all`),
      ]);
      setMine(m.progress ?? null);
      setAll(a.progress ?? []);
      if (m.progress?.current_page != null) setPage(String(m.progress.current_page));
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [sessionId, documentId]);

  useEffect(() => {
    if (!socket) return;
    const onProg = (p) => {
      if (p?.documentId !== documentId || !p.progress) return;
      const row = p.progress;

      if (row.user_id === user?.id) setMine(row);

      setAll((prev) => {
        const idx = prev.findIndex((x) => x.user_id === row.user_id);
        if (idx === -1) return [...prev, row];
        const next = prev.slice();
        next[idx] = { ...next[idx], ...row };
        return next;
      });
    };
    socket.on('progress:updated', onProg);
    return () => socket.off('progress:updated', onProg);
  }, [socket, documentId, user?.id]);

    async function save(e) {
      e.preventDefault();
      const n = Number(page);
      if (!Number.isInteger(n) || n < 1) { setError('Page must be a positive integer'); return; }
      if (totalPages && n > totalPages) { setError(`Page must be ≤ ${totalPages}`); return; }
    try {
      const res = await api.put(
        `/api/sessions/${sessionId}/documents/${documentId}/progress`,
        { currentPage: n }
      );
      const row = res.progress;
      if (row) {
        setMine(row);
        setAll((prev) => {
          const idx = prev.findIndex((x) => x.user_id === row.user_id);
          if (idx === -1) return [...prev, { ...row, display_name: user?.display_name }];
          const next = prev.slice();
          next[idx] = { ...next[idx], ...row };
          return next;
        });
      }
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="text-xs text-slate-500 mt-2">Loading progress…</div>;

  return (
    <div className="mt-2 pl-3 border-l-2 border-slate-700 text-xs space-y-1">
      {mine ? (
        <div className="text-slate-300">
          Your progress: page <span className="font-semibold">{mine.current_page}</span>
          {totalPages && <> / {totalPages}</>}
          {' '}(furthest <span className="font-semibold">{mine.furthest_page}</span>{totalPages && <> / {totalPages}</>})
        </div>
      ) : (
        <div className="text-slate-500">No progress recorded yet.</div>
      )}

      <form onSubmit={save} className="flex gap-2 items-center">
        <input
          type="number" min="1" max={totalPages ?? undefined}
          value={page} onChange={(e) => setPage(e.target.value)}
          placeholder="Page"
          className="w-20 px-2 py-1 rounded bg-slate-700 border border-slate-600 text-xs"
        />
        <button
          disabled={saving || !page}
          className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs"
        >{saving ? '…' : 'Update'}</button>
      </form>

      {error && <div className="text-red-400">{error}</div>}

      {all.length > 0 && (
        <details>
          <summary className="cursor-pointer text-slate-400">Everyone's progress</summary>
          <ul className="mt-1 space-y-0.5">
            {all.map((p) => (
              <li key={p.user_id} className="text-slate-400">
                {p.display_name}: {p.current_page}{totalPages && ` / ${totalPages}`}
                {' '}(furthest {p.furthest_page}{totalPages && ` / ${totalPages}`})
                {p.user_id === user?.id && ' (you)'}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}