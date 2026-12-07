import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getOrCreateUser } from '../db/users.ts';
import type { UserRecord } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { UnauthorizedError } from '../lib/errors.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: UserRecord;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function requireAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next(new UnauthorizedError('Unauthorized: Missing bearer token.'));
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@users.local`;
    const dbUser = await getOrCreateUser(decoded.uid, email);
    req.user = decoded;
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    next(new UnauthorizedError('Unauthorized: Invalid or expired token.'));
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@users.local`;
    const dbUser = await getOrCreateUser(decoded.uid, email);
    req.user = decoded;
    req.dbUser = dbUser;
  } catch {
    // Anonymous fallback for public paste creation if an optional token is stale.
  }
  next();
}
