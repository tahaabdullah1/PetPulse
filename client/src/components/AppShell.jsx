import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  AlertTriangleIcon,
  BellIcon,
  CalendarIcon,
  HeartPulseIcon,
  MailIcon,
  PawIcon,
  SettingsIcon,
  StethoscopeIcon,
  WhatsAppIcon,
} from './Icons.jsx';

const CLINIC_EMAIL = import.meta.env.VITE_CLINIC_EMAIL || 'petpulsesupport1@gmail.com';
const CLINIC_WHATSAPP = (import.meta.env.VITE_CLINIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => { setMobileMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setMobileMenuOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/register';

  // Auth pages (Login / Register) always render full-screen split layout without sidebar
  if (!user || isAuthRoute) {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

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
          <NavLink to="/owner" end className={linkClass} onClick={closeMobileMenu}>
            <PawIcon /> My Pets
          </NavLink>
          <NavLink to="/owner/book" className={linkClass} onClick={closeMobileMenu}>
            <CalendarIcon /> Book Visit
          </NavLink>
          <NavLink to="/owner/reminders" className={linkClass} onClick={closeMobileMenu}>
            <BellIcon /> Reminders
          </NavLink>
          <NavLink to="/owner/symptoms" className={linkClass} onClick={closeMobileMenu}>
            <AlertTriangleIcon /> Symptom Check
          </NavLink>
          <NavLink to="/owner/profile" className={linkClass} onClick={closeMobileMenu}>
            <SettingsIcon /> My Profile
          </NavLink>
        </>
      )}

      {user.role === 'staff' && (
        <>
          <NavLink to="/staff" end className={linkClass} onClick={closeMobileMenu}>
            <StethoscopeIcon /> Staff Queue
          </NavLink>
          <NavLink to="/staff/slots" className={linkClass} onClick={closeMobileMenu}>
            <CalendarIcon /> Create Availability Slot
          </NavLink>
        </>
      )}

      {user.role === 'admin' && (
        <>
          <NavLink to="/admin" className={linkClass} onClick={closeMobileMenu}>
            <SettingsIcon /> Admin Portal
          </NavLink>
          <NavLink to="/staff" end className={linkClass} onClick={closeMobileMenu}>
            <StethoscopeIcon /> Staff Queue
          </NavLink>
          <NavLink to="/staff/slots" className={linkClass} onClick={closeMobileMenu}>
            <CalendarIcon /> Create Availability Slot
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

        <header className="mobile-header">
          <div className="mobile-topbar">
            <Link to="/" className="mobile-brand" onClick={closeMobileMenu}>
              <span className="brand-mark" style={{ width: 32, height: 32 }}>
                <HeartPulseIcon size={17} />
              </span>
              PetPulse
            </Link>

            <button
              type="button"
              className="mobile-menu-btn"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>

          {mobileMenuOpen && (
            <div className="mobile-drawer" id="mobile-navigation">
              <nav className="mobile-drawer-nav" aria-label="Mobile navigation">
                {navItems}
              </nav>
              <div className="mobile-drawer-footer">
                <div className="user-chip" style={{ flex: 1 }}>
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
            </div>
          )}
        </header>

        <main className="workspace">{children}</main>

        <footer className="app-footer">
          <div className="app-footer-inner">
            <div className="app-footer-brand">
              <span className="app-footer-mark">
                <HeartPulseIcon size={15} />
              </span>
              <span>
                PetPulse
                <span className="app-footer-tagline">Calm, connected pet care</span>
              </span>
            </div>

            {user.role === 'owner' && (
              <div className="app-footer-contact" aria-label="Contact the clinic">
                <span className="app-footer-contact-label">Need help? Contact the clinic</span>
                <div className="app-footer-actions">
                  <a
                    className="footer-contact-btn mail"
                    href={`mailto:${CLINIC_EMAIL}?subject=${encodeURIComponent('PetPulse enquiry')}`}
                  >
                    <MailIcon size={16} /> Email Us
                  </a>
                  {CLINIC_WHATSAPP && (
                    <a
                      className="footer-contact-btn whatsapp"
                      href={`https://wa.me/${CLINIC_WHATSAPP}?text=${encodeURIComponent('Assalam o Alaikum, mujhe PetPulse ke baray mein maloomat chahiye.')}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <WhatsAppIcon size={16} /> Chat on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="app-footer-meta muted">
              Veterinary Clinic Portal &bull; &copy; {new Date().getFullYear()} PetPulse
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
