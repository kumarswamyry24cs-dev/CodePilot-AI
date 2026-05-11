const { publicUser, read, write } = require('../data/store');
const { decodeBase64, exchangeCodeForToken, githubRawFile, githubRequest } = require('../services/github.service');
const aiService = require('../services/ai.service');

function encodePath(filePath) {
  return filePath.split('/').map((part) => encodeURIComponent(part)).join('/');
}

function parseGitHubProfileUrl(profileUrl = '') {
  const value = String(profileUrl).trim();
  const match = value.match(/github\.com\/([^/?#]+)/i) || value.match(/^@?([A-Za-z0-9-]+)$/);
  return match?.[1] || '';
}

function requireGithubToken(req, res) {
  if (!req.user.githubAccessToken) {
    res.status(400).json({ message: 'Connect GitHub before using repository features' });
    return null;
  }

  return req.user.githubAccessToken;
}

const sourceFilePattern = /\.(js|jsx|ts|tsx|py|java|go|css|html|json|md)$/i;

function oauthStart(req, res) {
  if (!process.env.GITHUB_CLIENT_ID) {
    return res.status(500).json({ message: 'GITHUB_CLIENT_ID is not configured' });
  }

  const redirectUri = process.env.GITHUB_REDIRECT_URI || 'http://localhost:3000/api/v1/github/oauth/callback';
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'repo read:user user:email'
  });

  return res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
}

async function oauthCallback(req, res) {
  const { code } = req.query;

  if (!code) {
    return res.status(400).json({ message: 'GitHub OAuth code is required' });
  }

  try {
    const token = await exchangeCodeForToken(code);
    return res.json({
      message: 'GitHub token received. Send it to /api/v1/github/connect from your signed-in account.',
      token
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
}

async function connect(req, res) {
  const { accessToken } = req.body;

  if (!accessToken) {
    return res.status(400).json({ message: 'GitHub access token is required' });
  }

  try {
    const githubProfile = await githubRequest(accessToken, '/user');
    const db = read();
    const user = db.users.find((item) => item.id === req.user.id);

    user.githubAccessToken = accessToken;
    user.github = {
      id: githubProfile.id,
      login: githubProfile.login,
      avatarUrl: githubProfile.avatar_url,
      profileUrl: githubProfile.html_url
    };
    user.updatedAt = new Date().toISOString();

    write(db);

    return res.json({ user: publicUser(user) });
  } catch (error) {
    return res.status(400).json({ message: 'GitHub token could not be verified' });
  }
}

function disconnect(req, res) {
  const db = read();
  const user = db.users.find((item) => item.id === req.user.id);

  delete user.githubAccessToken;
  delete user.github;
  user.updatedAt = new Date().toISOString();
  write(db);

  return res.json({ user: publicUser(user) });
}

async function listRepositories(req, res) {
  const token = requireGithubToken(req, res);
  if (!token) return;

  try {
    const repos = await githubRequest(token, '/user/repos?sort=updated&per_page=50');
    return res.json({
      repositories: repos.map((repo) => ({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        language: repo.language,
        url: repo.html_url,
        updatedAt: repo.updated_at
      }))
    });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function listProfileRepositories(req, res) {
  const token = req.user.githubAccessToken || '';
  const username = parseGitHubProfileUrl(req.query.url || req.query.username);

  if (!username) {
    return res.status(400).json({ message: 'A valid GitHub profile URL or username is required' });
  }

  try {
    const repos = await githubRequest(token, `/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=100`);
    return res.json({
      profile: {
        username,
        url: `https://github.com/${username}`
      },
      repositories: repos.map((repo) => ({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        language: repo.language,
        url: repo.html_url,
        updatedAt: repo.updated_at
      }))
    });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function listBranches(req, res) {
  const token = req.user.githubAccessToken || '';

  try {
    const { owner, repo } = req.params;
    const branches = await githubRequest(token, `/repos/${owner}/${repo}/branches?per_page=100`);
    return res.json({ branches: branches.map((branch) => branch.name) });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function listFiles(req, res) {
  const token = req.user.githubAccessToken || '';

  try {
    const { owner, repo } = req.params;
    const branch = req.query.branch || 'main';
    const tree = await githubRequest(token, `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    const files = tree.tree
      .filter((item) => item.type === 'blob' || item.type === 'tree')
      .map((item) => ({
        path: item.path,
        size: item.size,
        sha: item.sha,
        type: item.type === 'tree' ? 'folder' : 'file'
      }));

    return res.json({ files });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function getFile(req, res) {
  const token = req.user.githubAccessToken || '';

  try {
    const { owner, repo } = req.params;
    const filePath = req.query.path;
    const branch = req.query.branch || 'main';

    if (!filePath) {
      return res.status(400).json({ message: 'File path is required' });
    }

    let file;
    let code;

    try {
      file = await githubRequest(
        token,
        `/repos/${owner}/${repo}/contents/${encodePath(filePath)}?ref=${encodeURIComponent(branch)}`
      );
      code = decodeBase64(file.content);
    } catch (error) {
      code = await githubRawFile(owner, repo, branch, filePath);
      file = { path: filePath, sha: '', size: Buffer.byteLength(code, 'utf8') };
    }

    return res.json({
      path: file.path,
      sha: file.sha,
      size: file.size,
      code
    });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function loadRepoSourceFiles(token, owner, repo, branch, limit = 16) {
  const tree = await githubRequest(token, `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const sourceFiles = tree.tree
    .filter((item) => item.type === 'blob' && sourceFilePattern.test(item.path) && (item.size || 0) <= 80000)
    .slice(0, limit);
  const files = [];

  for (const item of sourceFiles) {
    try {
      const file = await githubRequest(
        token,
        `/repos/${owner}/${repo}/contents/${encodePath(item.path)}?ref=${encodeURIComponent(branch)}`
      );
      files.push({
        path: file.path,
        size: file.size,
        code: decodeBase64(file.content)
      });
    } catch (error) {
      try {
        const code = await githubRawFile(owner, repo, branch, item.path);
        files.push({
          path: item.path,
          size: Buffer.byteLength(code, 'utf8'),
          code
        });
      } catch (rawError) {
        // Skip files that GitHub cannot return as normal text content.
      }
    }
  }

  return files;
}

async function analyzeRepository(req, res) {
  const token = req.user.githubAccessToken || '';

  try {
    const { owner, repo } = req.params;
    const repoInfo = await githubRequest(token, `/repos/${owner}/${repo}`);
    const branch = req.query.branch || repoInfo.default_branch || 'main';
    const files = await loadRepoSourceFiles(token, owner, repo, branch, 16);
    const analysis = await aiService.analyzeRepository({
      name: repoInfo.name,
      fullName: repoInfo.full_name,
      description: repoInfo.description,
      language: repoInfo.language,
      defaultBranch: branch,
      stars: repoInfo.stargazers_count,
      forks: repoInfo.forks_count
    }, files);

    return res.json({
      repository: {
        id: repoInfo.id,
        name: repoInfo.name,
        fullName: repoInfo.full_name,
        description: repoInfo.description,
        language: repoInfo.language,
        defaultBranch: branch,
        url: repoInfo.html_url
      },
      files: files.map((file) => ({ path: file.path, size: file.size })),
      analysis
    });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function explainSelection(req, res) {
  const token = req.user.githubAccessToken || '';

  try {
    const { owner, repo } = req.params;
    const { path, branch = 'main', startLine = 1, endLine = 80 } = req.body;

    if (!path) {
      return res.status(400).json({ message: 'File path is required' });
    }

    let fileCode;
    try {
      const file = await githubRequest(
        token,
        `/repos/${owner}/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`
      );
      fileCode = decodeBase64(file.content);
    } catch (error) {
      fileCode = await githubRawFile(owner, repo, branch, path);
    }
    const allLines = fileCode.split('\n');
    const start = Math.max(1, Number(startLine) || 1);
    const end = Math.min(allLines.length, Math.max(start, Number(endLine) || start + 80));
    const code = allLines.slice(start - 1, end).join('\n');
    const explanation = await aiService.explainCodeSelection(path, code);

    return res.json({ path, startLine: start, endLine: end, code, explanation });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function getPullRequestDiff(req, res) {
  const token = requireGithubToken(req, res);
  if (!token) return;

  try {
    const { owner, repo, number } = req.params;
    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${number}`, {
      headers: {
        Accept: 'application/vnd.github.v3.diff',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'CodePilot-AI'
      }
    });

    if (!response.ok) {
      return res.status(response.status).json({ message: 'Pull request diff could not be loaded' });
    }

    const diff = await response.text();
    return res.json({ diff });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

async function getPullRequestFiles(req, res) {
  const token = requireGithubToken(req, res);
  if (!token) return;

  try {
    const { owner, repo, number } = req.params;
    const files = await githubRequest(token, `/repos/${owner}/${repo}/pulls/${number}/files?per_page=100`);

    return res.json({
      files: files.map((file) => ({
        sha: file.sha,
        path: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        changes: file.changes,
        patch: file.patch || ''
      }))
    });
  } catch (error) {
    return res.status(502).json({ message: error.message });
  }
}

module.exports = {
  connect,
  disconnect,
  analyzeRepository,
  explainSelection,
  getFile,
  getPullRequestDiff,
  getPullRequestFiles,
  listProfileRepositories,
  listBranches,
  listFiles,
  listRepositories,
  oauthCallback,
  oauthStart
};
