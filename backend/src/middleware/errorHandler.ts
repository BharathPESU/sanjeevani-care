// ===========================================
// Error Handler Middleware
// ===========================================

import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError, sendError } from '../utils/errors';
import { logger } from '../utils/logger';

/**
 * Global Error Handler
 * 
 * Catches all errors and sends appropriate responses.
 * Handles:
 * - ApiError (custom errors)
 * - ZodError (validation errors)
 * - Firebase errors
 * - Unknown errors
 */
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  logger.error(`Error on ${req.method} ${req.path}:`, err);

  // Custom API errors
  if (err instanceof ApiError) {
    sendError(res, err, err.statusCode);
    return;
  }

  // Zod validation errors
  if (err instanceof ZodError) {
    const message = err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
    res.status(422).json({
      success: false,
      error: 'Validation error',
      details: err.errors,
    });
    return;
  }

  // Firebase errors
  if ((err as any).code?.startsWith('auth/')) {
    res.status(401).json({
      success: false,
      error: 'Authentication error',
      message: err.message,
    });
    return;
  }

  // Default to 500 Internal Server Error
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

/**
 * Not Found Handler
 * 
 * Catches requests to undefined routes
 */
export const notFoundHandler = (req: Request, res: Response): void => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    message: `Route ${req.method} ${req.path} not found`,
  });
};
