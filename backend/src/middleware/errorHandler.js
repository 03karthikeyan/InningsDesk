import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { sendError } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let code = err.code || 'INTERNAL_ERROR';
  let details = err.details || null;

  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    code = 'VALIDATION_ERROR';
    details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid identifier format for ${err.path}`;
    code = 'INVALID_ID';
  } else if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Database validation failed';
    code = 'MONGOOSE_VALIDATION_ERROR';
    details = Object.values(err.errors).map((item) => ({
      path: item.path,
      message: item.message,
    }));
  } else if (err.code === 11000) {
    statusCode = 409;
    message = 'Duplicate resource conflict';
    code = 'DUPLICATE_KEY';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
    code = 'TOKEN_EXPIRED';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
    code = 'TOKEN_INVALID';
  } else if (statusCode === 403 && !err.isOperational && /CORS/i.test(message)) {
    code = 'CORS_FORBIDDEN';
  }

  if (statusCode >= 500) {
    logger.error('Unhandled request error', {
      method: req.method,
      path: req.originalUrl,
      message: err.message,
      ...(env.isProduction ? {} : { stack: err.stack }),
    });
    if (env.isProduction) {
      message = 'Internal server error';
      details = null;
    }
  }

  return sendError(res, {
    statusCode,
    message,
    code,
    details,
  });
}
