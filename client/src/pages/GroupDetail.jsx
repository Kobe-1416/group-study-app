import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function GroupDetail() {
  const { groupId } = useParams();
  const { user } = useAuth();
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
                      {s.status} · {s.participant_count ?? 0} active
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