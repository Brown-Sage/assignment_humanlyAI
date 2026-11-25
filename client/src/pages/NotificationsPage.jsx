import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client.js';
import Pagination from '../components/Pagination.jsx';

export default function NotificationsPage() {
  const [data, setData] = useState({ notifications: [], unreadCount: 0, pagination: null });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications', { params: { page, limit: 15 } });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id) {
    await api.patch(`/notifications/${id}/read`);
    load();
  }

  async function markAllRead() {
    await api.patch('/notifications/read-all');
    load();
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-slate-500 text-sm mt-0.5">{data.unreadCount} unread</p>
        </div>
        {data.unreadCount > 0 && (
          <button
            onClick={markAllRead}
            className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
          >
            Mark all as read
          </button>
        )}
      </div>

      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>}

      {loading ? (
        <div className="text-slate-500 py-12 text-center">Loading…</div>
      ) : data.notifications.length === 0 ? (
        <div className="text-slate-500 py-12 text-center bg-white border border-slate-200 rounded-xl">
          No notifications yet.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start gap-3 ${n.isRead ? '' : 'bg-indigo-50/50'}`}
            >
              <div className={`w-2 h-2 rounded-full mt-2 shrink-0 ${n.isRead ? 'bg-slate-200' : 'bg-indigo-500'}`} />
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${n.isRead ? 'text-slate-500' : 'text-slate-800 font-medium'}`}>
                  {n.message}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {n.type.replace(/_/g, ' ')} · {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.ticket && (
                  <Link
                    to={`/tickets/${n.ticket.id}`}
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    View ticket
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="text-xs text-slate-500 hover:text-indigo-600"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Pagination pagination={data.pagination} onPage={setPage} />
    </div>
  );
}
