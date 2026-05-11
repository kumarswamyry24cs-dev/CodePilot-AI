const { read, publicUser } = require('../data/store');
const { verifyAccessToken } = require('../utils/auth');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Authentication is required' });
  }

  try {
    const payload = verifyAccessToken(token);
    const db = read();
    const user = db.users.find((item) => item.id === payload.sub);

    if (!user) {
      return res.status(401).json({ message: 'User account was not found' });
    }

    req.user = user;
    req.safeUser = publicUser(user);
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Session is invalid or expired' });
  }
}

module.exports = requireAuth;
