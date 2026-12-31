import Loader from '@/components/Loader';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import AppLayout from '@/layouts/AppLayout';
import ChangePassword from '@/pages/ChangePassword';
import ForgotPassword from '@/pages/ForgotPassword';
import Login from '@/pages/Login';
import ResetPassword from '@/pages/ResetPassword';
import { useAuth } from '@/context/AuthContext';
import { TempleProvider } from '@/context/TempleContext';

function Guard({ signedIn }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-4"><Loader /></div>;
  if (Boolean(user) !== signedIn) return <Navigate to={signedIn ? '/login' : '/'} replace />;
  return <Outlet />;
}

/** A temporary password must be replaced before anything else opens. */
function PasswordGate() {
  const { user } = useAuth();
  return user.mustChangePassword ? <ChangePassword forced /> : <TempleProvider><AppLayout /></TempleProvider>;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<Guard signedIn={false} />}>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Route>
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<Guard signedIn />}>
        <Route element={<PasswordGate />}>
          <Route path="*" element={null} />
        </Route>
      </Route>
    </Routes>
  );
}
