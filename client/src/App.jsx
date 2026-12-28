import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { AppShell } from './components/AppShell.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { ChatwootWidget } from './components/ChatwootWidget.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { OwnerPetsPage } from './pages/OwnerPetsPage.jsx';
import { PetTimelinePage } from './pages/PetTimelinePage.jsx';
import { BookAppointmentPage } from './pages/BookAppointmentPage.jsx';
import { RemindersPage } from './pages/RemindersPage.jsx';
import { OwnerProfilePage } from './pages/OwnerProfilePage.jsx';
import { SymptomGuidancePage } from './pages/SymptomGuidancePage.jsx';
import { StaffQueuePage } from './pages/StaffQueuePage.jsx';
import { AdminPortalPage } from './pages/AdminPortalPage.jsx';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="workspace">Loading session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role === 'staff') return <Navigate to="/staff" replace />;
  return <Navigate to="/owner" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <ChatwootWidget />
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/owner"
              element={
                <ProtectedRoute roles={['owner']}>
                  <OwnerPetsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/pets/:id"
              element={
                <ProtectedRoute roles={['owner']}>
                  <PetTimelinePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/book"
              element={
                <ProtectedRoute roles={['owner']}>
                  <BookAppointmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/reminders"
              element={
                <ProtectedRoute roles={['owner']}>
                  <RemindersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/profile"
              element={
                <ProtectedRoute roles={['owner']}>
                  <OwnerProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/symptoms"
              element={
                <ProtectedRoute roles={['owner']}>
                  <SymptomGuidancePage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/staff"
              element={
                <ProtectedRoute roles={['staff', 'admin']}>
                  <StaffQueuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff/slots"
              element={
                <ProtectedRoute roles={['staff', 'admin']}>
                  <StaffQueuePage slotsOnly />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminPortalPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </AuthProvider>
  );
}
