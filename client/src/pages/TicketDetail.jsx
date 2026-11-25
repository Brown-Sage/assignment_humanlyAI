import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge, PriorityBadge, CategoryBadge } from '../components/Badges.jsx';

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const CATEGORIES = ['BILLING', 'TECHNICAL', 'ACCOUNT', 'FEATURE_REQUEST', 'OTHER'];

export default function TicketDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user.role === 'ADMIN';

  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/tickets/${id}`);
      setTicket(res.data.ticket);
      setEditForm({
        title: res.data.ticket.title,
        description: res.data.ticket.description,
        category: res.data.ticket.category,
      });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function addComment(e) {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPosting(true);
    try {
      await api.post(`/tickets/${id}/comments`, { body: commentBody });
      setCommentBody('');
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPosting(false);
    }
  }

  async function changeStatus(status) {
    try {
      await api.patch(`/tickets/${id}/status`, { status });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function changePriority(priority) {
    try {
      await api.patch(`/tickets/${id}`, { priority });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function saveEdit(e) {
    e.preventDefault();
    try {
      await api.patch(`/tickets/${id}`, editForm);
      setEditOpen(false);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function deleteTicket() {
    if (!window.confirm('Delete this ticket permanently?')) return;
    try {
      await api.delete(`/tickets/${id}`);
      navigate('/tickets');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  if (error && !ticket) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>
        <Link to="/tickets" className="text-sm text-indigo-600 hover:underline mt-4 inline-block">
          ← Back to tickets
        </Link>
      </div>
    );
  }
  if (!ticket) return <div className="text-slate-500 py-12 text-center">Loading…</div>;

  const canModify = isAdmin || ticket.authorId === user.id;

  return (
    <div className="max-w-3xl mx-auto">
      <Link to="/tickets" className="text-sm text-slate-500 hover:text-indigo-600 mb-4 inline-block">
        ← Back to tickets
      </Link>

      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3 mb-4">{error}</div>}

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{ticket.title}</h1>
            <p className="text-xs text-slate-400 mt-1">
              Opened by {ticket.author.name}
              {isAdmin ? ` (${ticket.author.email})` : ''} · {new Date(ticket.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <CategoryBadge category={ticket.category} />
          </div>
        </div>

        <p className="text-slate-700 mt-4 whitespace-pre-wrap">{ticket.description}</p>

        {canModify && (
          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
            {!editOpen && (
              <button
                onClick={() => setEditOpen(true)}
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 hover:bg-slate-50"
              >
                Edit details
              </button>
            )}
            <button
              onClick={deleteTicket}
              className="px-3 py-1.5 text-sm rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
            >
              Delete ticket
            </button>
          </div>
        )}

        {editOpen && (
          <form onSubmit={saveEdit} className="mt-4 space-y-3 bg-slate-50 rounded-lg p-4">
            <input
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              minLength={5}
              required
            />
            <textarea
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              rows={4}
              minLength={20}
              required
            />
            <select
              value={editForm.category}
              onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c.replace('_', ' ')}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <button type="submit" className="bg-indigo-600 text-white px-4 py-1.5 rounded-lg text-sm hover:bg-indigo-700">
                Save
              </button>
              <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-1.5 rounded-lg text-sm border border-slate-200">
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 mt-4">
          <h2 className="text-sm font-semibold text-slate-700 mb-3">Admin controls</h2>
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <span className="text-xs text-slate-500 block mb-1">Status</span>
              <select
                value={ticket.status}
                onChange={(e) => changeStatus(e.target.value)}
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <span className="text-xs text-slate-500 block mb-1">Priority</span>
              <select
                value={ticket.priority}
                onChange={(e) => changePriority(e.target.value)}
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 mt-4">
        <h2 className="text-sm font-semibold text-slate-700 mb-4">
          Comments ({ticket.comments.length})
        </h2>
        <div className="space-y-4">
          {ticket.comments.length === 0 && (
            <p className="text-sm text-slate-400">No comments yet.</p>
          )}
          {ticket.comments.map((comment) => (
            <div key={comment.id} className="flex gap-3">
              <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-semibold shrink-0">
                {comment.author.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <div className="text-sm">
                  <span className="font-medium text-slate-800">{comment.author.name}</span>
                  <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] uppercase bg-slate-100 text-slate-500">
                    {comment.author.role}
                  </span>
                  <span className="text-slate-400 ml-2 text-xs">
                    {new Date(comment.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{comment.body}</p>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addComment} className="mt-6 flex gap-3">
          <input
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder={isAdmin ? 'Respond to the user…' : 'Add a comment…'}
            maxLength={2000}
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={posting || !commentBody.trim()}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {posting ? 'Sending…' : 'Comment'}
          </button>
        </form>
      </div>
    </div>
  );
}
