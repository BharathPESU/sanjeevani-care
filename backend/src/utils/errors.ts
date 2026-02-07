// ===========================================
// Error Handling Utilities
// ===========================================

import { Response } from 'express';
import { logger } from './logger';
import { ApiResponse } from '../types';

// Custom API Error class
export class ApiError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(statusCode: number, message: string, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Common error types
export const errors = {
  unauthorized: (message = 'Unauthorized access') => 
    new ApiError(401, message),
  
  forbidden: (message = 'Access forbidden') => 
    new ApiError(403, message),
  
  notFound: (resource = 'Resource') => 
    new ApiError(404, `${resource} not found`),
  
  badRequest: (message = 'Invalid request') => 
    new ApiError(400, message),
  
  conflict: (message = 'Resource already exists') => 
    new ApiError(409, message),
  
  internal: (message = 'Internal server error') => 
    new ApiError(500, message, false),
  
  validation: (message: string) => 
    new ApiError(422, message),
  
  rateLimit: () => 
    new ApiError(429, 'Too many requests, please try again later'),
};

// Send error response
export const sendError = (
  res: Response, 
  error: Error | ApiError, 
  statusCode = 500
): Response => {
  const code = error instanceof ApiError ? error.statusCode : statusCode;
  
  if (!(error instanceof ApiError) || !error.isOperational) {
    logger.error('Unexpected error:', error);
  }

  const response: ApiResponse = {
    success: false,
    error: error.message,
  };

  return res.status(code).json(response);
};

// Send success response
export const sendSuccess = <T>(
  res: Response, 
  data: T, 
  message?: string,
  statusCode = 200
): Response => {
  const response: ApiResponse<T> = {
    success: true,
    data,
    message,
  };

  return res.status(statusCode).json(response);
};
