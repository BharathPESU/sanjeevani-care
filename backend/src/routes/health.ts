// ===========================================
// Health Check Route
// ===========================================

import { Router, Request, Response } from 'express';

const router = Router();

/**
 * GET /health
 * Health check endpoint for Cloud Run
 */
router.get('/', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'sanjeevani-care-api',
    version: process.env.npm_package_version || '1.0.0',
  });
});

/**
 * GET /health/ready
 * Readiness check - verify all dependencies
 */
router.get('/ready', async (req: Request, res: Response) => {
  try {
    // Add checks for Firebase, etc. if needed
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'not ready',
      error: (error as Error).message,
    });
  }
});

export default router;
