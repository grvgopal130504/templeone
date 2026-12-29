import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import AppLayout from '@/layouts/AppLayout';
import Accounts from '@/pages/Accounts';
import Collections from '@/pages/Collections';
import Hundi from '@/pages/Hundi';
import HundiDetail from '@/pages/HundiDetail';
import Budgets from '@/pages/Budgets';
import ExpenseDetail from '@/pages/ExpenseDetail';
import Expenses from '@/pages/Expenses';
import Chit from '@/pages/Chit';
import ChitGroup from '@/pages/ChitGroup';
import FestivalDetail from '@/pages/FestivalDetail';
import Festivals from '@/pages/Festivals';
import Reports from '@/pages/Reports';
import BankAccounts from '@/pages/BankAccounts';
import ChangePassword from '@/pages/ChangePassword';
import Committees from '@/pages/Committees';
import Families from '@/pages/Families';
import MemberDetail from '@/pages/MemberDetail';
import Members from '@/pages/Members';
import Organisations from '@/pages/Organisations';
import TempleAccess from '@/pages/TempleAccess';
import Temples from '@/pages/Temples';
import Users from '@/pages/Users';
import Dashboard from '@/pages/Dashboard';
import ForgotPassword from '@/pages/ForgotPassword';
import Login from '@/pages/Login';
import ResetPassword from '@/pages/ResetPassword';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { TempleProvider } from '@/context/TempleContext';

function Guard({ signedIn }) {
  const { user, loading } = useAuth();
  const { t } = usePreferences();
  if (loading) return <p role="status" className="p-6">{t('common.loading')}</p>;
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
          <Route index element={<Dashboard />} />
          <Route path="organisations" element={<Organisations />} />
          <Route path="temples" element={<Temples />} />
          <Route path="members" element={<Members />} />
          <Route path="members/:id" element={<MemberDetail />} />
          <Route path="families" element={<Families />} />
          <Route path="committees" element={<Committees />} />
          <Route path="bank-accounts" element={<BankAccounts />} />
          <Route path="access" element={<TempleAccess />} />
          <Route path="users" element={<Users />} />
          <Route path="collections" element={<Collections />} />
          <Route path="hundi" element={<Hundi />} />
          <Route path="hundi/:id" element={<HundiDetail />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="expenses/:id" element={<ExpenseDetail />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="chit" element={<Chit />} />
          <Route path="chit/:id" element={<ChitGroup />} />
          <Route path="festivals" element={<Festivals />} />
          <Route path="festivals/:id" element={<FestivalDetail />} />
          <Route path="reports" element={<Reports />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="password" element={<ChangePassword />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
