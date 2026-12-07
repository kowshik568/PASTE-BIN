import { Router, type NextFunction, type Request, type Response } from 'express';
import { resolveRequestTime } from '../lib/clock.ts';
import {
  checkDatabaseHealth,
  createPaste,
  deleteUserPaste,
  listUserPastes,
  retrievePasteAndIncrementView,
} from '../lib/paste-service.ts';
import { buildPasteUrl, resolveBaseUrl } from '../lib/url.ts';
import { validateCreatePastePayload } from '../lib/validation.ts';
import {
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import type {
  CreatePasteResponse,
  PasteLanguage,
  RetrievePasteResponse,
} from '../types/paste.ts';

export function createApiRouter(): Router {
  const router = Router();

  // Enforce strict no-store caching and MIME sniffing protection on all API responses.
  router.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // GET /api/healthz
  router.get('/healthz', async (_req: Request, res: Response) => {
    try {
      await checkDatabaseHealth();
      res.status(200).json({ ok: true });
    } catch {
      res.status(503).json({
        ok: false,
        error: 'Database health check failed.',
      });
    }
  });

  // POST /api/pastes (anonymous supported; optionally associates signed-in user)
  router.post(
    '/pastes',
    optionalAuth,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
      try {
        const now = resolveRequestTime(req.headers);
        const validated = validateCreatePastePayload(req.body);
        const created = await createPaste(validated, now, req.dbUser?.id ?? null);
        const baseUrl = resolveBaseUrl(req);

        const response: CreatePasteResponse = {
          id: created.id,
          url: buildPasteUrl(baseUrl, created.id),
          title: created.title,
          language: created.language as PasteLanguage,
          expires_at: created.expiresAt ? created.expiresAt.toISOString() : null,
          max_views: created.maxViews,
          created_at: created.createdAt.toISOString(),
        };

        res.status(201).json(response);
      } catch (error) {
        next(error);
      }
    }
  );

  // GET /api/pastes/:id (atomic view increment + expiration check)
  router.get(
    '/pastes/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const now = resolveRequestTime(req.headers);
        const rawId = req.params.id;
        const id = Array.isArray(rawId) ? rawId[0] : rawId;
        const { record, remainingViews } = await retrievePasteAndIncrementView(
          id,
          now
        );

        const response: RetrievePasteResponse = {
          id: record.id,
          content: record.content,
          title: record.title,
          language: record.language as PasteLanguage,
          remaining_views: remainingViews,
          expires_at: record.expiresAt ? record.expiresAt.toISOString() : null,
          created_at: record.createdAt.toISOString(),
          view_count: record.viewCount,
          max_views: record.maxViews,
        };

        res.status(200).json(response);
      } catch (error) {
        next(error);
      }
    }
  );

  // GET /api/my-pastes (authenticated user's paste history)
  router.get(
    '/my-pastes',
    requireAuth,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
      try {
        const now = resolveRequestTime(req.headers);
        const baseUrl = resolveBaseUrl(req);
        const pastes = await listUserPastes(req.dbUser!.id, now, baseUrl);
        res.status(200).json({ pastes });
      } catch (error) {
        next(error);
      }
    }
  );

  // DELETE /api/pastes/:id (authenticated owner soft-delete)
  router.delete(
    '/pastes/:id',
    requireAuth,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
      try {
        const now = resolveRequestTime(req.headers);
        const rawId = req.params.id;
        const id = Array.isArray(rawId) ? rawId[0] : rawId;
        await deleteUserPaste(id, req.dbUser!.id, now);
        res.status(200).json({ ok: true, id });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
