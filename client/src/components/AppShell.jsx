import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  BellIcon,
  CalendarIcon,
  HeartPulseIcon,
  PawIcon,

  SettingsIcon,
  StethoscopeIcon,
} from './Icons.jsx';

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/register';

  // Auth pages (Login / Register) always render full-screen split layout without sidebar
  if (!user || isAuthRoute) {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const linkClass = ({ isActive }) => (isActive ? 'side-link active' : 'side-link');

  const portalLabel =
    user.role === 'admin'
      ? 'Clinic Administration'
      : user.role === 'staff'
        ? 'Veterinary Staff Workspace'
        : 'Pet Owner Portal';

  const navItems = (
    <>
      {user.role === 'owner' && (
        <>
          <NavLink to="/owner" end className={linkClass}>
            <PawIcon /> My Pets
          </NavLink>
          <NavLink to="/owner/book" className={linkClass}>
            <CalendarIcon /> Book Visit
          </NavLink>
          <NavLink to="/owner/reminders" className={linkClass}>
            <BellIcon /> Reminders
          </NavLink>
        </>
      )}

      {user.role === 'staff' && (
        <NavLink to="/staff" className={linkClass}>
          <StethoscopeIcon /> Staff Queue
        </NavLink>
      )}

      {user.role === 'admin' && (
        <>
          <NavLink to="/admin" className={linkClass}>
            <SettingsIcon /> Admin Portal
          </NavLink>
          <NavLink to="/staff" className={linkClass}>
            <StethoscopeIcon /> Staff Queue
          </NavLink>
        </>
      )}
    </>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <div>
          <Link to="/" className="sidebar-brand">
            <span className="brand-mark">
              <HeartPulseIcon size={20} />
            </span>
            PetPulse
          </Link>
          <div className="sidebar-section-label">Navigation</div>
          <nav className="sidebar-nav">{navItems}</nav>
        </div>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">
              {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="user-chip-name">{user.name}</div>
              <div className="user-chip-role">{user.role}</div>
            </div>
          </div>
          <button type="button" className="ghost-light" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-context">
            <span className="live-indicator" aria-hidden="true" />
            <span>{portalLabel}</span>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <span className="badge">{user.role.toUpperCase()}</span>
          </div>
        </header>

        <header className="mobile-topbar">
          <Link to="/" className="sidebar-brand" style={{ border: 'none', padding: 0, margin: 0 }}>
            <span className="brand-mark">
              <HeartPulseIcon size={18} />
            </span>
            PetPulse
          </Link>
          <div className="row" style={{ gap: 8 }}>
            {navItems}
            <button type="button" className="ghost-light" onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        </header>

        <main className="workspace">{children}</main>
      </div>
    </div>
  );
}
