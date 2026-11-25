import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const isAdmin = user.role === 'ADMIN';

  const linkClass = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
    }`;

  async function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 flex items-center justify-between h-16">
          <div className="flex items-center gap-6">
            <Link to="/" className="text-lg font-bold text-indigo-600">
              HelpDesk
            </Link>
            <nav className="flex items-center gap-1">
              {isAdmin && (
                <NavLink to="/admin" end className={linkClass}>
                  Dashboard
                </NavLink>
              )}
              <NavLink to="/tickets" className={linkClass}>
                {isAdmin ? 'All Tickets' : 'My Tickets'}
              </NavLink>
              <NavLink to="/notifications" className={linkClass}>
                Notifications
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin/activity" className={linkClass}>
                  Activity Log
                </NavLink>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium text-slate-800">{user.name}</div>
              <div className="text-xs text-slate-500">{user.role}</div>
            </div>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 text-sm text-slate-600 hover:text-red-600 border border-slate-200 rounded-lg hover:border-red-200"
            >
              Logout
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
