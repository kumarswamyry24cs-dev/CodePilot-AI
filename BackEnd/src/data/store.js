const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const dataDir = path.join(__dirname, '../../data');
const dbPath = path.join(dataDir, 'database.json');

const defaultState = {
  users: [],
  sessions: [],
  workspaces: [],
  workspaceMembers: [],
  workspaceInvites: [],
  projects: [],
  reviews: [],
  snippets: [],
  usageEvents: []
};

function ensureStore() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(defaultState, null, 2));
  }
}

function read() {
  ensureStore();
  const raw = fs.readFileSync(dbPath, 'utf8');
  return { ...defaultState, ...JSON.parse(raw || '{}') };
}

function write(nextState) {
  ensureStore();
  fs.writeFileSync(dbPath, JSON.stringify(nextState, null, 2));
}

function now() {
  return new Date().toISOString();
}

function createId() {
  return randomUUID();
}

function publicUser(user) {
  if (!user) return null;

  const { passwordHash, githubAccessToken, ...safeUser } = user;
  return {
    ...safeUser,
    hasGithubConnection: Boolean(githubAccessToken)
  };
}

module.exports = {
  createId,
  now,
  publicUser,
  read,
  write
};
