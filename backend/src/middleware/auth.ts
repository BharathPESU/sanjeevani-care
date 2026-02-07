// ===========================================
// Firebase Authentication Middleware
// ===========================================
// Verifies Firebase ID tokens from the frontend

import { Request, Response, NextFunction } from 'express';
import { getAuth } from '../config/firebase';
import { errors, sendError } from '../utils/errors';
import { logger } from '../utils/logger';
import { DecodedToken } from '../types';

/**
 * Authentication Middleware
 * 
 * Expects: Authorization header with Bearer token
 * Example: "Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..."
 * 
 * On success: Attaches decoded user to req.user
 * On failure: Returns 401 Unauthorized
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      sendError(res, errors.unauthorized('No token provided'));
      return;
    }

    const token = authHeader.split('Bearer ')[1];

    if (!token) {
      sendError(res, errors.unauthorized('Invalid token format'));
      return;
    }

    // Verify the Firebase ID token
    const decodedToken = await getAuth().verifyIdToken(token);

    // Attach user info to request
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      name: decodedToken.name,
      picture: decodedToken.picture,
      email_verified: decodedToken.email_verified,
    } as DecodedToken;

    logger.debug(`Authenticated user: ${decodedToken.uid}`);
    next();
  } catch (error: any) {
    logger.error('Authentication error:', error.message);
    
    if (error.code === 'auth/id-token-expired') {
      sendError(res, errors.unauthorized('Token expired'));
      return;
    }
    
    if (error.code === 'auth/id-token-revoked') {
      sendError(res, errors.unauthorized('Token revoked'));
      return;
    }

    sendError(res, errors.unauthorized('Invalid token'));
  }
};

/**
 * Optional Authentication Middleware
 * 
 * Same as authenticate, but doesn't fail if no token is provided.
 * Useful for endpoints that work differently for logged-in vs anonymous users.
 */
export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      // No token, continue without user
      next();
      return;
    }

    const token = authHeader.split('Bearer ')[1];

    if (token) {
      const decodedToken = await getAuth().verifyIdToken(token);
      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email,
        name: decodedToken.name,
        picture: decodedToken.picture,
        email_verified: decodedToken.email_verified,
      } as DecodedToken;
    }

    next();
  } catch (error) {
    // Token invalid, continue without user
    next();
  }
};
