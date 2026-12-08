import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { db } from '../db/index.ts';
import { auditEvents } from '../db/schema.ts';
import { ROLES, hasActionPerm, hasModuleAccess, type ActionPermission, type AppModule, type UserRole } from '../shared/rbac.ts';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  departmentId: number | null;
  buildingId: number | null;
  isActive: boolean;
  isTemporary: boolean;
  accessExpiresAt: Date | null;
}

export interface AuthRequest extends Request {
  authUser?: DbUser;
  effectiveRole?: UserRole;
  firebaseUid?: string;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentification requise : jeton manquant.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@xaviera.local`,
      decoded.name
    );

    if (!dbUser.isActive) {
      return res.status(403).json({ error: 'Ce compte utilisateur est désactivé.' });
    }
    if (dbUser.isTemporary && dbUser.accessExpiresAt && new Date(dbUser.accessExpiresAt) < new Date()) {
      return res.status(403).json({ error: 'Accès temporaire expiré.' });
    }

    req.firebaseUid = decoded.uid;
    req.authUser = dbUser;

    // Only admin_system can preview another role via X-Acting-Role header for recipe testing;
    // non-admin users NEVER escalate or alter their role.
    const requestedRole = req.headers['x-acting-role'] as string | undefined;
    if (
      dbUser.role === 'admin_system' &&
      requestedRole &&
      (ROLES as readonly string[]).includes(requestedRole)
    ) {
      req.effectiveRole = requestedRole as UserRole;
    } else {
      req.effectiveRole = dbUser.role as UserRole;
    }

    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    return res.status(401).json({ error: 'Session invalide ou expirée. Veuillez vous reconnecter.' });
  }
};

export const requireModule = (mod: AppModule) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.effectiveRole || req.authUser?.role || 'auditor';
    if (!hasModuleAccess(role, mod)) {
      return res.status(403).json({
        error: `Accès refusé au module "${mod}" pour le rôle "${role}".`,
      });
    }
    next();
  };
};

export const requirePermission = (action: ActionPermission) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.effectiveRole || req.authUser?.role || 'auditor';
    if (!hasActionPerm(role, action)) {
      return res.status(403).json({
        error: `Action "${action}" non autorisée pour le rôle "${role}".`,
      });
    }
    next();
  };
};

export async function recordAudit(
  txOrDb: any,
  req: AuthRequest,
  params: {
    action: string;
    entityType: string;
    entityId: string | number;
    buildingId?: number | null;
    reason?: string;
    beforeState?: unknown;
    afterState?: unknown;
  }
) {
  const actor = req.authUser;
  await txOrDb.insert(auditEvents).values({
    actorUid: actor?.uid || 'system',
    actorName: actor?.displayName || actor?.email || 'Système',
    actorRole: req.effectiveRole || actor?.role || 'system',
    action: params.action,
    entityType: params.entityType,
    entityId: String(params.entityId),
    buildingId: params.buildingId ?? null,
    reason: params.reason || '',
    beforeState: params.beforeState ?? null,
    afterState: params.afterState ?? null,
  });
}

export { db };
