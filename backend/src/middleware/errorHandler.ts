import { Request, Response, NextFunction } from 'express';
import { AppError } from '../lib/AppError';

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error('Global Error Handler caught:', err);

  // If it's our custom AppError, format it nicely
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.errorCode,
        message: err.message,
      },
    });
  }

  // Handle errors that were thrown as simple objects (legacy support for this codebase)
  if (err.status && (err.message || err.code)) {
    return res.status(err.status).json({
      error: {
        code: err.code || 'INTERNAL_ERROR',
        message: err.message || 'An unexpected error occurred',
      },
    });
  }

  // Fallback for unhandled exceptions
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong',
    },
  });
};
