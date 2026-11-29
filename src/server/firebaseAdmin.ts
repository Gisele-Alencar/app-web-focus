import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

/**
 * Firebase Admin Auth token verification only (verifyIdToken).
 * Requires NO Google Cloud IAM roles and works on Starter Tier projects.
 */
const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);

export const BOOTSTRAP_ADMIN_EMAIL =
  (process.env.BOOTSTRAP_ADMIN_EMAIL || 'giselealencar.ms@gmail.com').trim().toLowerCase();

export async function verifyFirebaseBearerToken(authHeader?: string): Promise<DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  try {
    return await adminAuth.verifyIdToken(token);
  } catch (err) {
    console.warn('[Auth] Token verification failed:', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

export function isVerifiedBootstrapAdmin(decoded: DecodedIdToken): boolean {
  return Boolean(
    decoded.email_verified === true &&
      typeof decoded.email === 'string' &&
      decoded.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
  );
}
