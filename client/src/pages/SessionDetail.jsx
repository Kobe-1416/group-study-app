import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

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

        <p className="text-slate-500 text-sm">Documents, progress, and chat coming next.</p>
      </main>
    </div>
  );
}