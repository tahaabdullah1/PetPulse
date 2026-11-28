import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

  return (
    <nav className="nav">
      <Link to="/" className="nav-brand">
        PetPulse
      </Link>

      <div className="nav-links">
        {!user && (
          <>
            <NavLink to="/login" className="nav-btn-outline">
              Sign In
            </NavLink>
            <NavLink to="/register" className="nav-btn-primary">
              Get Started
            </NavLink>
          </>
        )}

        {user?.role === 'owner' && (
          <>
            <NavLink to="/owner" end className={navClass}>
              My Pets
            </NavLink>
            <NavLink to="/owner/book" className={navClass}>
              Book Visit
            </NavLink>
            <NavLink to="/owner/reminders" className={navClass}>
              Reminders
            </NavLink>
          </>
        )}

        {user?.role === 'staff' && (
          <NavLink to="/staff" className={navClass}>
            Staff Queue
          </NavLink>
        )}

        {user?.role === 'admin' && (
          <>
            <NavLink to="/admin" className={navClass}>
              Admin Portal
            </NavLink>
            <NavLink to="/staff" className={navClass}>
              Staff Queue
            </NavLink>
          </>
        )}

        {user && (
          <>
            <span className="badge">
              {user.name} ({user.role})
            </span>
            <button type="button" className="nav-btn-outline" style={{ background: 'transparent' }} onClick={handleLogout}>
              Logout
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
