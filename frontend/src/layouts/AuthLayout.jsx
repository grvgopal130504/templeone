import PreferenceControls from '@/components/PreferenceControls';
import { Card } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';

export default function AuthLayout({ title, children }) {
  const { t } = usePreferences();
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-center border-r-4 border-gold bg-navy p-16 text-white lg:flex">
        <h1 className="text-5xl font-bold tracking-wide text-gold">NEXORA</h1>
        <p className="mt-4 max-w-md text-xl">{t('app.tagline')}</p>
      </section>
      <section className="flex flex-col p-4">
        <div className="flex justify-end"><PreferenceControls /></div>
        <div className="flex flex-1 items-center justify-center">
          <Card className="w-full max-w-sm space-y-4">
            <p className="text-sm font-bold tracking-widest text-saffron lg:hidden">NEXORA</p>
            <h2 className="text-xl font-semibold">{title}</h2>
            {children}
          </Card>
        </div>
      </section>
    </main>
  );
}
