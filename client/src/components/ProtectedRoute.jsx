import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="workspace">Loading session...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (roles && !roles.includes(user.role)) {
    const home =
      user.role === 'admin' ? '/admin' : user.role === 'staff' ? '/staff' : '/owner';
    return <Navigate to={home} replace />;
  }

  return children;
}
