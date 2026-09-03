import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/AdminLayout';
import { LoadingState } from './components/StateViews';
import { AuthProvider, useAuth } from './lib/auth';
import { ToastProvider } from './lib/toast';
import AuditPage from './pages/AuditPage';
import DashboardPage from './pages/DashboardPage';
import DisplayPage from './pages/DisplayPage';
import HistoryPage from './pages/HistoryPage';
import LoginPage from './pages/LoginPage';
import RateLocksPage from './pages/RateLocksPage';
import RatesPage from './pages/RatesPage';
import SettingsPage from './pages/SettingsPage';

function ProtectedRoute() {
  const { token, user, ready } = useAuth();
  if (!ready) return <LoadingState label="Preparing session" />;
  if (!token) return <Navigate to="/login" replace />;
  if (!user || user.role !== 'admin') return <Navigate to="/login" replace />;
  return <AdminLayout />;
}

function HomeRedirect() {
  const { token, user, ready } = useAuth();
  if (!ready) return <LoadingState label="Preparing session" />;
  const isAdmin = Boolean(token && user?.role === 'admin');
  return <Navigate to={isAdmin ? '/admin/dashboard' : '/display'} replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/display" element={<DisplayPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/admin/dashboard" element={<DashboardPage />} />
        <Route path="/admin/rates" element={<RatesPage />} />
        <Route path="/admin/history" element={<HistoryPage />} />
        <Route path="/admin/rate-locks" element={<RateLocksPage />} />
        <Route path="/admin/settings" element={<SettingsPage />} />
        <Route path="/admin/audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}
