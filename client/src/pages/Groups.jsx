import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Groups() {
  const { user, logout } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [joinCode, setJoinCode] = useState('');

  async function load() {
    setLoading(true); setError('');
    try {
      const data = await api.get('/api/groups');
      setGroups(data.groups ?? []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function onCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/api/groups', { name, description: description || undefined });
      setName(''); setDescription(''); setShowCreate(false);
      await load();
    } catch (err) { setError(err.message); }
  }

  async function onJoin(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/api/groups/join', { joinCode });
      setJoinCode('');
      await load();
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-800 px-6 py-4 flex justify-between items-center">
        <Link to="/dashboard" className="text-xl font-bold">Group Study</Link>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-400">{user?.display_name}</span>
          <button onClick={logout} className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600">Log out</button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        <h1 className="text-2xl font-bold">Your groups</h1>

        {error && <div className="p-3 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">{error}</div>}

        <div className="grid md:grid-cols-2 gap-4">
          <form onSubmit={onCreate} className="bg-slate-800 p-4 rounded-lg space-y-3">
            <h2 className="font-semibold">Create a group</h2>
            <input
              required value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Group name" minLength={2} maxLength={120}
              className="w-full px-3 py-2 rounded bg-slate-700 border border-slate-600"
            />
            <input
              value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="w-full px-3 py-2 rounded bg-slate-700 border border-slate-600"
            />
            <button className="w-full py-2 rounded bg-indigo-600 hover:bg-indigo-500 font-semibold">Create</button>
          </form>

          <form onSubmit={onJoin} className="bg-slate-800 p-4 rounded-lg space-y-3">
            <h2 className="font-semibold">Join with code</h2>
            <input
              required value={joinCode} onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Join code" maxLength={20}
              className="w-full px-3 py-2 rounded bg-slate-700 border border-slate-600 uppercase"
            />
            <button className="w-full py-2 rounded bg-emerald-600 hover:bg-emerald-500 font-semibold">Join</button>
          </form>
        </div>

        {loading ? (
          <p className="text-slate-400">Loading…</p>
        ) : groups.length === 0 ? (
          <p className="text-slate-400">No groups yet. Create one above.</p>
        ) : (
          <ul className="space-y-3">
            {groups.map((g) => (
              <li key={g.id} className="bg-slate-800 p-4 rounded-lg">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-semibold text-lg">{g.name}</h3>
                    {g.description && <p className="text-slate-400 text-sm">{g.description}</p>}
                    <p className="text-xs text-slate-500 mt-2">
                      Your role: <span className="text-slate-300">{g.role}</span> · Join code: <span className="font-mono text-slate-300">{g.join_code ?? '—'}</span>
                    </p>
                  </div>
                  <Link
                    to={`/groups/${g.id}`}
                    className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-sm"
                  >Open</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}