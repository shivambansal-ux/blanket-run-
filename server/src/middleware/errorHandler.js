export function errorHandler(err, req, res, _next) {
  if (err?.status) {
    return res.status(err.status).json({
      error: err.message,
      code: err.code || 'APP_ERROR',
      ...err.extra
    });
  }

  console.error('[API Error]', err);
  return res.status(500).json({
    error: 'An unexpected server error occurred.',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
}
