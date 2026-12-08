import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  if (isInstalled || !isInstallable) return null;

  return (
    <button
      onClick={promptInstall}
      type="button"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#870B0B] hover:bg-[#680808] transition-colors cursor-pointer"
      title="Installer l'application sur cet appareil"
    >
      <Download className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Installer</span>
    </button>
  );
}
