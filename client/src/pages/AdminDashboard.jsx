import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const STATUS_COLORS = {
  OPEN: 'bg-blue-500',
  IN_PROGRESS: 'bg-amber-500',
  RESOLVED: 'bg-green-500',
  CLOSED: 'bg-slate-400',
};

export default function AdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/stats')
      .then((res) => setStats(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  if (error) return <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>;
  if (!stats) return <div className="text-slate-500 py-12 text-center">Loading dashboard…</div>;

  const maxStatus = Math.max(1, ...Object.values(stats.byStatus));
  const cards = [
    { label: 'Total tickets', value: stats.totals.tickets },
    { label: 'Unresolved', value: stats.totals.unresolved },
    { label: 'Registered users', value: stats.totals.users },
    { label: 'Comments', value: stats.totals.comments },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900 mb-1">Admin Dashboard</h1>
      <p className="text-slate-500 text-sm mb-6">Welcome back, {user.name}</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {cards.map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-3xl font-bold text-slate-900">{card.value}</div>
            <div className="text-sm text-slate-500 mt-1">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-700 mb-4">Tickets by status</h2>
          <div className="space-y-3">
            {Object.entries(stats.byStatus).map(([status, count]) => (
              <div key={status} className="flex items-center gap-3">
                <span className="w-28 text-sm text-slate-600">{status.replace('_', ' ')}</span>
                <div className="flex-1 h-6 bg-slate-100 rounded-lg overflow-hidden">
                  <div
                    className={`h-full ${STATUS_COLORS[status] || 'bg-indigo-500'}`}
                    style={{ width: `${(count / maxStatus) * 100}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-slate-700 w-8 text-right">{count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4">By priority</h2>
          <div className="space-y-2">
            {['URGENT', 'HIGH', 'MEDIUM', 'LOW'].map((p) => (
              <div key={p} className="flex justify-between text-sm">
                <span className="text-slate-600">{p}</span>
                <span className="font-semibold text-slate-800">{stats.byPriority[p] || 0}</span>
              </div>
            ))}
          </div>
          <h2 className="text-sm font-semibold text-slate-700 mb-2 mt-6">By category</h2>
          <div className="space-y-2">
            {Object.entries(stats.byCategory).map(([c, n]) => (
              <div key={c} className="flex justify-between text-sm">
                <span className="text-slate-600">{c.replace('_', ' ')}</span>
                <span className="font-semibold text-slate-800">{n}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-700 mb-4">Recent activity</h2>
        <div className="space-y-2">
          {stats.recentActivity.length === 0 && (
            <p className="text-sm text-slate-400">No activity yet.</p>
          )}
          {stats.recentActivity.map((log) => (
            <div key={log.id} className="flex justify-between text-sm py-1.5 border-b border-slate-50 last:border-0">
              <span className="text-slate-600">{log.message}</span>
              <span className="text-xs text-slate-400 shrink-0 ml-4">
                {log.actor?.name || 'System'} · {new Date(log.createdAt).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
        <Link to="/admin/activity" className="text-sm text-indigo-600 hover:underline mt-3 inline-block">
          View full activity log →
        </Link>
      </div>
    </div>
  );
}
