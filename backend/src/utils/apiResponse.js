export function sendSuccess(res, { statusCode = 200, message = 'OK', data = null, meta = undefined } = {}) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

export function sendError(res, { statusCode = 500, message = 'Internal server error', code = 'INTERNAL_ERROR', details = null } = {}) {
  const payload = {
    success: false,
    message,
    error: {
      code,
      ...(details ? { details } : {}),
    },
  };

  return res.status(statusCode).json(payload);
}
