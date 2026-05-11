const bcrypt = require('bcryptjs');
const { createId, now, publicUser, read, write } = require('../data/store');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../utils/auth');

function issueTokens(db, user, req) {
  const session = {
    id: createId(),
    userId: user.id,
    userAgent: req.headers['user-agent'] || 'Unknown client',
    createdAt: now(),
    lastUsedAt: now()
  };

  db.sessions.push(session);

  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(session),
    sessionId: session.id
  };
}

async function register(req, res) {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
  }

  if (password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters' });
  }

  const db = read();
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = db.users.find((user) => user.email === normalizedEmail);

  if (existingUser) {
    return res.status(409).json({ message: 'An account already exists with this email' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = {
    id: createId(),
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'user',
    preferences: {
      theme: 'dark',
      defaultLanguage: 'javascript',
      emailReports: true
    },
    createdAt: now(),
    updatedAt: now()
  };

  db.users.push(user);
  const tokens = issueTokens(db, user, req);
  write(db);

  return res.status(201).json({ user: publicUser(user), ...tokens });
}

async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const db = read();
  const user = db.users.find((item) => item.email === email.trim().toLowerCase());

  if (!user) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const tokens = issueTokens(db, user, req);
  write(db);

  return res.json({ user: publicUser(user), ...tokens });
}

function refresh(req, res) {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({ message: 'Refresh token is required' });
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const db = read();
    const session = db.sessions.find((item) => item.id === payload.sid && item.userId === payload.sub);
    const user = db.users.find((item) => item.id === payload.sub);

    if (!session || !user) {
      return res.status(401).json({ message: 'Refresh session was not found' });
    }

    session.lastUsedAt = now();
    write(db);

    return res.json({ accessToken: signAccessToken(user), user: publicUser(user) });
  } catch (error) {
    return res.status(401).json({ message: 'Refresh token is invalid or expired' });
  }
}

function me(req, res) {
  return res.json({ user: req.safeUser });
}

function updateProfile(req, res) {
  const { name, preferences } = req.body;
  const db = read();
  const user = db.users.find((item) => item.id === req.user.id);

  if (name) {
    user.name = name.trim();
  }

  if (preferences && typeof preferences === 'object') {
    user.preferences = {
      ...user.preferences,
      ...preferences
    };
  }

  user.updatedAt = now();
  write(db);

  return res.json({ user: publicUser(user) });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: 'Current password and new password are required' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ message: 'New password must be at least 8 characters' });
  }

  const db = read();
  const user = db.users.find((item) => item.id === req.user.id);
  const validPassword = await bcrypt.compare(currentPassword, user.passwordHash);

  if (!validPassword) {
    return res.status(401).json({ message: 'Current password is incorrect' });
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.updatedAt = now();
  db.sessions = db.sessions.filter((session) => session.userId !== user.id);
  write(db);

  return res.json({ message: 'Password changed. Please sign in again.' });
}

function logout(req, res) {
  const { sessionId } = req.body;
  const db = read();

  db.sessions = db.sessions.filter((session) => session.id !== sessionId);
  write(db);

  return res.json({ message: 'Logged out' });
}

module.exports = {
  changePassword,
  login,
  logout,
  me,
  refresh,
  register,
  updateProfile
};
