import express, { Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { requestIdMiddleware } from './middleware/requestId.middleware';
import { errorHandler } from './middleware/errorHandler.middleware';
import authRoutes from './routes/auth.routes';
import fileRoutes from './routes/file.routes';
import userRoutes from './routes/user.routes';
import adminRoutes from './routes/admin.routes';

/**
 * Creates and configures the Express application with the full middleware stack.
 * Middleware is applied in order:
 * 1. Request ID (traceability)
 * 2. Helmet (security headers)
 * 3. CORS (cross-origin policy)
 * 4. JSON body parser
 * 5. Rate limiters (applied at route level)
 * 6. Routes
 * 7. 404 handler
 * 8. Global error handler
 */
export function createApp(): express.Application {
  const app = express();

  // 1. Request ID middleware — generates or extracts X-Request-Id header
  app.use(requestIdMiddleware);

  // 2. Helmet — security headers (X-Content-Type-Options, X-Frame-Options, HSTS)
  app.use(helmet({
    contentSecurityPolicy: false, // CSP managed separately if needed
    hsts: {
      maxAge: 31536000, // 1 year in seconds
      includeSubDomains: true,
    },
    frameguard: {
      action: 'deny',
    },
    noSniff: true,
  }));

  // 3. CORS — configured for frontend origin
  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  app.use(cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Requested-With'],
    credentials: true,
  }));

  // 4. JSON body parser
  app.use(express.json({ limit: '10mb' }));

  // 5. Rate limiters are applied at the route level within route files
  // authRateLimiter → auth routes
  // uploadRateLimiter → file upload routes

  // Health check endpoint
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  // 6. Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/user', userRoutes);
  app.use('/api/admin', adminRoutes);

  // 7. 404 handler — catch-all for undefined routes
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: 'NotFound',
      message: 'The requested resource was not found',
      statusCode: 404,
    });
  });

  // 8. Global error handler
  app.use(errorHandler);

  return app;
}

export default createApp;
