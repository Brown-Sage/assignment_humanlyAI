import { useState, useEffect } from 'react';
import { api, getErrorMessage } from '../api/client.js';
import Pagination from '../components/Pagination.jsx';

const TYPE_COLORS = {
  TICKET_CREATED: 'bg-blue-100 text-blue-700',
  TICKET_UPDATED: 'bg-slate-100 text-slate-600',
  STATUS_CHANGED: 'bg-amber-100 text-amber-700',
  TICKET_RESOLVED: 'bg-green-100 text-green-700',
  COMMENT_ADDED: 'bg-indigo-100 text-indigo-700',
};

export default function ActivityLogPage() {
  const [data, setData] = useState({ logs: [], pagination: null });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get('/admin/activity-logs', { params: { page, limit: 20 } })
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [page]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Activity Log</h1>
      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>}
      {loading ? (
        <div className="text-slate-500 py-12 text-center">Loading…</div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.logs.length === 0 && <p className="text-sm text-slate-400 p-6">No activity.</p>}
          {data.logs.map((log) => (
            <div key={log.id} className="p-4 flex items-start gap-3">
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${TYPE_COLORS[log.type] || ''}`}>
                {log.type.replace(/_/g, ' ')}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-700">{log.message}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  by {log.actor?.name || 'System'} ({log.actor?.role || '—'})
                  {log.ticket && (
                    <>
                      {' '}· ticket{' '}
                      <span className="text-indigo-600">{log.ticket.title}</span>
                    </>
                  )}
                </p>
              </div>
              <span className="text-xs text-slate-400 shrink-0">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
      <Pagination pagination={data.pagination} onPage={setPage} />
    </div>
  );
}
