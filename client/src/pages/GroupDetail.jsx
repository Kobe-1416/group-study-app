import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';

export default function GroupDetail() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const socket = useSocket();
  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true); setError('');
    try {
      const [g, m, s] = await Promise.all([
        api.get(`/api/groups/${groupId}`),
        api.get(`/api/groups/${groupId}/members`),
        api.get(`/api/groups/${groupId}/sessions`),
      ]);
      setGroup(g.group ?? null);
      setMembers(m.members ?? []);
      setSessions(s.sessions ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [groupId]);

  useEffect(() => {
  if (!socket) return;
  socket.emit('group:join', groupId, (ack) => {
    if (ack?.error) console.error('[group] join failed:', ack.error);
  });

  const onSessionCreated = (payload) => {
    if (payload?.groupId !== groupId) return;
    setSessions((prev) => {
      if (prev.some((s) => s.id === payload.session.id)) return prev;
      return [payload.session, ...prev];
    });
  };
  const onMemberJoined = (payload) => {
    if (payload?.groupId !== groupId) return;
    const m = payload.member;
    setMembers((prev) => {
      if (prev.some((x) => x.id === m.user_id)) return prev;
      return [...prev, { id: m.user_id, display_name: m.display_name, role: m.role, joined_at: m.joined_at }];
    });
  };
  const onParticipant = (payload) => {
    if (payload?.groupId !== groupId) return;
    setSessions((prev) => prev.map((s) => {
      if (s.id !== payload.sessionId) return s;
      const delta = payload.action === 'joined' ? 1 : -1;
      return { ...s, active_participants: Math.max(0, (s.active_participants ?? 0) + delta) };
    }));
  };
  const onEnded = (payload) => {
    if (payload?.groupId !== groupId) return;
    setSessions((prev) => prev.map((s) => {
      if (s.id !== payload.sessionId) return s;
      return { ...s, status: 'ended', active_participants: 0 };
    }));
  };

  socket.on('group:session_created', onSessionCreated);
  socket.on('group:member_joined', onMemberJoined);
  socket.on('session:participant_update', onParticipant);
  socket.on('session:ended', onEnded);

  return () => {
    socket.off('group:session_created', onSessionCreated);
    socket.off('group:member_joined', onMemberJoined);
    socket.off('session:participant_update', onParticipant);
    socket.off('session:ended', onEnded);
    socket.emit('group:leave', groupId);
  };
}, [socket, groupId]);

  async function onCreateSession(e) {
    e.preventDefault();
    setError(''); setCreating(true);
    try {
      await api.post(`/api/groups/${groupId}/sessions`, { title: newTitle });
      setNewTitle('');
      await load();
    } catch (err) { setError(err.message); }
    finally { setCreating(false); }
  }

  if (loading) return <div className="min-h-screen bg-slate-900 text-slate-400 p-8">Loading…</div>;
  if (error && !group) return <div className="min-h-screen bg-slate-900 text-red-400 p-8">{error}</div>;
  if (!group) return <div className="min-h-screen bg-slate-900 text-slate-400 p-8">Group not found</div>;

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-800 px-6 py-4 flex justify-between items-center">
        <Link to="/groups" className="text-slate-400 hover:text-white">← Groups</Link>
        <span className="text-sm text-slate-400">{user?.display_name}</span>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-6">
        {error && <div className="p-3 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">{error}</div>}

        <div>
          <h1 className="text-2xl font-bold">{group.name}</h1>
          {group.description && <p className="text-slate-400">{group.description}</p>}
          <p className="text-xs text-slate-500 mt-1">
            Join code: <span className="font-mono text-slate-300">{group.join_code}</span>
            {group.myRole && <> · Your role: <span className="text-slate-300">{group.myRole}</span></>}
          </p>
        </div>

        <div className="bg-slate-800 p-4 rounded-lg space-y-3">
          <h2 className="font-semibold">Study sessions</h2>
          <form onSubmit={onCreateSession} className="flex gap-2">
            <input
              required value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Session title" minLength={2} maxLength={160}
              className="flex-1 px-3 py-2 rounded bg-slate-700 border border-slate-600"
            />
            <button disabled={creating} className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-50">
              {creating ? 'Creating…' : 'Create'}
            </button>
          </form>

          {sessions.length === 0 ? (
            <p className="text-slate-500 text-sm">No sessions yet.</p>
          ) : (
            <ul className="divide-y divide-slate-700">
              {sessions.map((s) => (
                <li key={s.id} className="py-2 flex justify-between items-center text-sm">
                  <div>
                    <Link to={`/groups/${groupId}/sessions/${s.id}`} className="font-medium hover:text-indigo-400">
                      {s.title}
                    </Link>
                    <div className="text-xs text-slate-500">
                      {s.status} · {s.active_participants ?? 0} active
                    </div>
                  </div>
                  <Link
                    to={`/groups/${groupId}/sessions/${s.id}`}
                    className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600"
                  >Open</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <GroupDocuments groupId={groupId} />
        <div className="bg-slate-800 p-4 rounded-lg">
          <h2 className="font-semibold mb-3">Members ({members.length})</h2>
          <ul className="divide-y divide-slate-700">
            {members.map((m) => (
              <li key={m.id} className="py-2 flex justify-between text-sm">
                <span>{m.display_name}</span>
                <span className="text-slate-400">{m.role}</span>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}

function GroupDocuments({ groupId }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const socket = useSocket();

  async function load() {
    setLoading(true); setError('');
    try {
      const data = await api.get(`/api/groups/${groupId}/documents`);
      setDocs(data.documents ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [groupId]);

  useEffect(() => {
    if (!socket) return;
    const onUploaded = (payload) => {
      if (payload?.groupId !== groupId) return;
      const d = payload.document;
      setDocs((prev) => prev.some((x) => x.id === d.id) ? prev : [d, ...prev]);
    };
    socket.on('group:document_uploaded', onUploaded);
    return () => socket.off('group:document_uploaded', onUploaded);
  }, [socket, groupId]);

  async function onUpload(e) {
    e.preventDefault();
    if (!file) { setError('Choose a PDF first'); return; }
    setError(''); setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', title);
      await api.upload(`/api/groups/${groupId}/documents`, fd);
      setFile(null); setTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await load();
    } catch (err) { setError(err.message); }
    finally { setUploading(false); }
  }

  return (
    <div className="bg-slate-800 p-4 rounded-lg space-y-3">
      <h2 className="font-semibold">Documents</h2>

      <form onSubmit={onUpload} className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={fileInputRef}
          type="file" accept="application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="flex-1 text-sm text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600"
        />
        <input
          required value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="Title" minLength={1} maxLength={200}
          className="px-3 py-2 rounded bg-slate-700 border border-slate-600 text-sm"
        />
        <button
          disabled={uploading || !file}
          className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-semibold disabled:opacity-50 text-sm"
        >{uploading ? 'Uploading…' : 'Upload'}</button>
      </form>

      {error && <p className="text-red-400 text-sm">{error}</p>}

      {loading ? (
        <p className="text-slate-500 text-sm">Loading…</p>
      ) : docs.length === 0 ? (
        <p className="text-slate-500 text-sm">No documents yet.</p>
      ) : (
        <ul className="divide-y divide-slate-700">
          {docs.map((d) => (
            <li key={d.id} className="py-2 flex justify-between items-center text-sm">
              <div>
                <div className="font-medium">{d.title}</div>
                <div className="text-xs text-slate-500">
                  {d.original_filename} · {(Number(d.file_size_bytes) / 1024).toFixed(1)} KB
                  {' · '}by {d.uploaded_by_name}
                </div>
              </div>
              <a
                href={`${import.meta.env.VITE_API_URL || ''}/api/documents/${d.id}/file`}
                target="_blank" rel="noreferrer"
                className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600"
              >Download</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}