const jwt = require('jsonwebtoken');

const accessSecret = process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-me';
const refreshSecret = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me';

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    accessSecret,
    { expiresIn: '2h' }
  );
}

function signRefreshToken(session) {
  return jwt.sign(
    { sid: session.id, sub: session.userId },
    refreshSecret,
    { expiresIn: '14d' }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, accessSecret);
}

function verifyRefreshToken(token) {
  return jwt.verify(token, refreshSecret);
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken
};
