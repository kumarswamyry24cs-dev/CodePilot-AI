function notFound(req, res) {
  return res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) {
  const status = err.statusCode || err.status || 500;

  if (status >= 500) {
    console.error(err);
  }

  return res.status(status).json({
    message: status >= 500 ? 'Something went wrong on the server' : err.message
  });
}

module.exports = {
  errorHandler,
  notFound
};
