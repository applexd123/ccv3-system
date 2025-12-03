import type { Response } from 'express';

/**
 * Success response format
 */
export interface SuccessResponse<T = any> {
  success: true;
  data: T;
}

/**
 * Error response format
 */
export interface ErrorResponse {
  success: false;
  error: {
    message: string;
    code?: string;
    details?: any;
  };
}

/**
 * Send success response
 */
export const sendSuccess = <T>(res: Response, data: T, statusCode = 200) => {
  res.status(statusCode).json({
    success: true,
    data,
  } as SuccessResponse<T>);
};

/**
 * Send error response
 */
export const sendError = (
  res: Response,
  message: string,
  statusCode = 400,
  details?: any
) => {
  res.status(statusCode).json({
    success: false,
    error: {
      message,
      ...(details && { details }),
    },
  } as ErrorResponse);
};

/**
 * Send created response (201)
 */
export const sendCreated = <T>(res: Response, data: T) => {
  sendSuccess(res, data, 201);
};

/**
 * Send no content response (204)
 */
export const sendNoContent = (res: Response) => {
  res.status(204).send();
};
