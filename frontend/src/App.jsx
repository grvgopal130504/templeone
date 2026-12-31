import { BrowserRouter } from 'react-router-dom';
import { LoaderScreen } from '@/components/Loader';
import { AuthProvider } from '@/context/AuthContext';
import { PreferencesProvider } from '@/context/PreferencesContext';
import AppRoutes from '@/routes/AppRoutes';

export default function App() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
      <LoaderScreen />
    </PreferencesProvider>
  );
}
