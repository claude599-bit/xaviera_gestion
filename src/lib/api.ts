import { User } from 'firebase/auth';

let currentUserGetter: (() => User | null) | null = null;
let actingRoleOverride: string | null = null;

export function bindAuthUserGetter(getter: () => User | null) {
  currentUserGetter = getter;
}

export function setActingRoleOverride(role: string | null) {
  actingRoleOverride = role;
}

export function getActingRoleOverride(): string | null {
  return actingRoleOverride;
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const user = currentUserGetter ? currentUserGetter() : null;
  if (!user) {
    throw new Error('Session non authentifiée.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (actingRoleOverride) {
    headers.set('X-Acting-Role', actingRoleOverride);
  }
  if (options.body && !headers.has('Content-Type') && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Erreur serveur (${res.status})`);
  }
  return data as T;
}

export async function apiDownloadCsv(url: string, filename: string) {
  const user = currentUserGetter ? currentUserGetter() : null;
  if (!user) throw new Error('Session non authentifiée.');
  const token = await user.getIdToken();
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (actingRoleOverride) headers.set('X-Acting-Role', actingRoleOverride);

  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error('Erreur lors du téléchargement.');
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

export function formatXaf(amount: number | null | undefined): string {
  const n = Number(amount || 0);
  return `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
}

export function formatDateFr(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '—';
  const d = typeof dateStr === 'string' && dateStr.length === 10 ? new Date(`${dateStr}T00:00:00`) : new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const HK_STATUS_LABELS: Record<string, string> = {
  inspected: 'Inspectée (prête)',
  clean: 'Propre à vérifier',
  occupied: 'Occupée',
  dirty: 'Sale / à nettoyer',
  in_progress: 'Ménage en cours',
  to_check: 'À contrôler',
  dnd: 'Ne pas déranger',
  out_of_service: 'Hors service',
};

export const RES_STATUS_LABELS: Record<string, string> = {
  request: 'Demande',
  option: 'Option',
  confirmed: 'Confirmée',
  guaranteed: 'Garantie',
  prepaid: 'Prépaiement',
  checked_in: 'En séjour',
  checked_out: 'Départ effectué',
  cancelled: 'Annulée',
  no_show: 'No-show',
  closed: 'Clôturée',
};
