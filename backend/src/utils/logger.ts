// ===========================================
// Winston Logger Configuration
// ===========================================

import winston from 'winston';
import { config } from '../config/env';

const { combine, timestamp, printf, colorize, errors } = winston.format;

// Custom format for development
const devFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

// Custom format for production (JSON)
const prodFormat = printf(({ level, message, timestamp, ...meta }) => {
  return JSON.stringify({
    timestamp,
    level,
    message,
    ...meta,
  });
});

export const logger = winston.createLogger({
  level: config.isDev ? 'debug' : 'info',
  format: combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true })
  ),
  transports: [
    new winston.transports.Console({
      format: config.isDev
        ? combine(colorize(), devFormat)
        : prodFormat,
    }),
  ],
});

// Stream for Morgan (HTTP logging)
export const morganStream = {
  write: (message: string) => {
    logger.http(message.trim());
  },
};
