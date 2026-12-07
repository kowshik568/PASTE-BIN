import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { AppError, PayloadTooLargeError, ValidationError } from './lib/errors.ts';
import { createApiRouter } from './routes/api.ts';

// 320 KiB JSON envelope limit accommodates 256 KiB UTF-8 content plus metadata overhead.
const MAX_JSON_BODY_SIZE = '320kb';

export function createApiApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('etag', false);
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: MAX_JSON_BODY_SIZE,
      strict: true,
    })
  );

  // Catch malformed JSON syntax errors and payload-too-large errors from body-parser.
  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      next: NextFunction
    ): void => {
      if (err && typeof err === 'object') {
        const bodyErr = err as { type?: string; status?: number; statusCode?: number };
        if (bodyErr.type === 'entity.too.large' || bodyErr.status === 413) {
          const payloadErr = new PayloadTooLargeError(
            'Request body exceeds the 320 KiB limit.'
          );
          res.status(payloadErr.statusCode).json(payloadErr.toJSON());
          return;
        }
        if (
          bodyErr.type === 'entity.parse.failed' ||
          err instanceof SyntaxError ||
          bodyErr.status === 400
        ) {
          const syntaxErr = new ValidationError('Malformed JSON in request body.');
          res.status(syntaxErr.statusCode).json(syntaxErr.toJSON());
          return;
        }
      }
      next(err);
    }
  );

  app.use('/api', createApiRouter());

  // Unmatched API routes return consistent JSON 404.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'API endpoint not found.',
      code: 'NOT_FOUND',
    });
  });

  // Global safe error handler: never expose stack traces or raw DB errors.
  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      _next: NextFunction
    ): void => {
      if (err instanceof AppError) {
        res.status(err.statusCode).json(err.toJSON());
        return;
      }

      console.error('Unhandled server error:', err);
      res.status(500).json({
        error: 'An unexpected internal error occurred.',
        code: 'INTERNAL_SERVER_ERROR',
      });
    }
  );

  return app;
}
