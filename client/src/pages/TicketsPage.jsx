import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge, PriorityBadge, CategoryBadge } from '../components/Badges.jsx';
import Pagination from '../components/Pagination.jsx';

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const CATEGORIES = ['BILLING', 'TECHNICAL', 'ACCOUNT', 'FEATURE_REQUEST', 'OTHER'];

export default function TicketsPage() {
  const { user } = useAuth();
  const isAdmin = user.role === 'ADMIN';

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    priority: '',
    category: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
  });
  const [data, setData] = useState({ tickets: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = Object.fromEntries(
          Object.entries(filters).filter(([, v]) => v !== '' && v !== null)
        );
        const res = await api.get('/tickets', { params, signal: controller.signal });
        if (!controller.signal.aborted) setData(res.data);
      } catch (err) {
        if (!controller.signal.aborted) setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.search ? 400 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters]);

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isAdmin ? 'All Tickets' : 'My Tickets'}
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {isAdmin ? 'Tickets submitted by all users' : 'Tickets you have submitted'}
          </p>
        </div>
        {!isAdmin && (
          <Link
            to="/tickets/new"
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
          >
            + New Ticket
          </Link>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 grid grid-cols-2 md:grid-cols-6 gap-3">
        <input
          value={filters.search}
          onChange={(e) => setFilter('search', e.target.value)}
          placeholder="Search title/description…"
          className="col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select value={filters.status} onChange={(e) => setFilter('status', e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
        <select value={filters.priority} onChange={(e) => setFilter('priority', e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filters.category} onChange={(e) => setFilter('category', e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
        </select>
        <select
          value={`${filters.sortBy}:${filters.sortOrder}`}
          onChange={(e) => {
            const [sortBy, sortOrder] = e.target.value.split(':');
            setFilters((f) => ({ ...f, sortBy, sortOrder, page: 1 }));
          }}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
        >
          <option value="createdAt:desc">Newest first</option>
          <option value="createdAt:asc">Oldest first</option>
          <option value="priority:desc">Priority (high → low)</option>
          <option value="priority:asc">Priority (low → high)</option>
          <option value="status:asc">Status (A→Z)</option>
          <option value="updatedAt:desc">Recently updated</option>
        </select>
      </div>

      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3 mb-4">{error}</div>}

      {loading ? (
        <div className="text-slate-500 py-12 text-center">Loading tickets…</div>
      ) : data.tickets.length === 0 ? (
        <div className="text-slate-500 py-12 text-center bg-white border border-slate-200 rounded-xl">
          No tickets found.
        </div>
      ) : (
        <div className="space-y-3">
          {data.tickets.map((ticket) => (
            <Link
              key={ticket.id}
              to={`/tickets/${ticket.id}`}
              className="block bg-white border border-slate-200 rounded-xl p-5 hover:border-indigo-300 hover:shadow-sm transition"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-slate-900">{ticket.title}</h3>
                  <p className="text-sm text-slate-500 mt-1 line-clamp-2">{ticket.description}</p>
                  <p className="text-xs text-slate-400 mt-2">
                    by {ticket.author.name}
                    {isAdmin ? ` (${ticket.author.email})` : ''} ·{' '}
                    {new Date(ticket.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <StatusBadge status={ticket.status} />
                  <PriorityBadge priority={ticket.priority} />
                  <CategoryBadge category={ticket.category} />
                  <span className="text-xs text-slate-400">{ticket._count.comments} comments</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Pagination pagination={data.pagination} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
    </div>
  );
}
