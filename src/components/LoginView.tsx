import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Building2, LockKeyhole } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

interface LoginViewProps {
  authError: string | null;
}

export function LoginView({ authError }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setLocalError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      setLocalError(err?.message || 'Connexion interrompue.');
    } finally {
      setLoading(false);
    }
  };

  const errMsg = localError || authError;

  return (
    <div className="min-h-screen bg-[#FAF8F5] xaviera-motif-bg flex flex-col justify-between p-6 md:p-12">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between border-b border-stone-200 pb-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/Xaviera_Hotel_Logo_4K_Transparent_f3a25990.png"
            alt="Xaviera Hôtel"
            className="h-12 w-auto object-contain"
          />
        </div>
        <div className="text-right text-xs text-stone-600">
          <p className="font-semibold text-stone-800 uppercase tracking-wider">Yaoundé · Cameroun</p>
          <p>Système interne de gestion hôtelière</p>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <section className="lg:col-span-7 space-y-6">
          <div className="w-16 h-1 bg-[#DE9433]" />
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900 leading-tight">
            XAVIERA GESTION
          </h1>
          <p className="text-base text-stone-700 leading-relaxed max-w-xl">
            Plateforme unifiée de pilotage des opérations de Xaviera Hôtel : hébergement, réception,
            étages, maintenance, points de vente, stocks, ressources humaines et finance sur vos trois
            bâtiments.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white border border-stone-200 p-4">
              <Building2 className="w-5 h-5 text-[#870B0B] mb-2" />
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-900">3 Bâtiments</p>
              <p className="text-xs text-stone-600 mt-1">Architecture configurable et vue 3D/2D unifiée.</p>
            </div>
            <div className="bg-white border border-stone-200 p-4">
              <ShieldCheck className="w-5 h-5 text-[#870B0B] mb-2" />
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-900">15 Profils RBAC</p>
              <p className="text-xs text-stone-600 mt-1">Accès cloisonnés et journal d’audit horodaté.</p>
            </div>
            <div className="bg-white border border-stone-200 p-4">
              <LockKeyhole className="w-5 h-5 text-[#870B0B] mb-2" />
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-900">Traçabilité XAF</p>
              <p className="text-xs text-stone-600 mt-1">Folios, caisses, clôture journalière et exports.</p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-stone-200 shadow-sm p-8">
          <div className="mb-6 pb-4 border-b border-stone-200">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#870B0B]">
              Accès collaborateur
            </p>
            <h2 className="text-xl font-bold text-stone-900 mt-1">Connexion sécurisée</h2>
            <p className="text-xs text-stone-600 mt-1">
              Identifiez-vous avec votre compte Google professionnel autorisé pour accéder à votre espace.
            </p>
          </div>

          {errMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-xs text-red-800">
              {errMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="w-full py-3 px-4 bg-[#870B0B] hover:bg-[#680808] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 bg-white p-0.5 rounded-sm" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{loading ? 'Connexion en cours...' : 'Se connecter avec Google'}</span>
          </button>

          <p className="text-[11px] text-stone-500 mt-5 leading-relaxed">
            Les autorisations applicatives sont appliquées côté serveur selon votre rôle nominatif.
            Toute action sensible est enregistrée au journal d’audit.
          </p>
        </section>
      </main>

      <footer className="max-w-5xl w-full mx-auto border-t border-stone-200 pt-4 flex flex-wrap items-center justify-between text-xs text-stone-500 gap-2">
        <span>Xaviera Hôtel — Usage interne exclusif</span>
        <span>Devise : Franc CFA (XAF) · Fuseau : Africa/Douala</span>
      </footer>
    </div>
  );
}
