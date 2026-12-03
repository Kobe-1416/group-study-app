import { useAuth } from '../context/AuthContext.jsx';
import { Link } from 'react-router-dom';

export default function Dashboard() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen bg-slate-900 text-white p-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <button onClick={logout} className="px-4 py-2 rounded bg-slate-700 hover:bg-slate-600">
          Log out
        </button>
      </div>
      <Link to="/groups" className="inline-block mt-8 px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500">
        View groups
      </Link>
      <p className="mt-8 text-slate-500">Groups, sessions, documents coming next.</p>
    </div>
  );
}