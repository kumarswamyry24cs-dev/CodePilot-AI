const responseCache = new Map();
const cacheTtlMs = 10 * 60 * 1000;

function getCached(key) {
  const cached = responseCache.get(key);
  if (!cached) return null;
  if (Date.now() - cached.createdAt > cacheTtlMs) {
    responseCache.delete(key);
    return null;
  }
  return cached.data;
}

function setCached(key, data) {
  responseCache.set(key, { createdAt: Date.now(), data });
}

function appGithubToken(token) {
  return token || process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
}

async function githubRequest(token, endpoint) {
  const resolvedToken = appGithubToken(token);
  const cacheKey = `${resolvedToken ? 'token' : 'public'}:${endpoint}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CodePilot-AI'
  };

  if (resolvedToken) {
    headers.Authorization = `Bearer ${resolvedToken}`;
  }

  const response = await fetch(`https://api.github.com${endpoint}`, {
    headers
  });

  if (!response.ok) {
    const details = await response.text();
    let message = details;

    try {
      const parsed = JSON.parse(details);
      message = parsed.message || details;
    } catch (error) {
      message = details;
    }

    if (response.status === 403 && /rate limit/i.test(message)) {
      const staleCached = responseCache.get(cacheKey)?.data;
      if (staleCached) return staleCached;

      const credentialHint = resolvedToken
        ? 'The configured GitHub token also hit its limit. Wait a few minutes, then try again.'
        : 'Add GITHUB_TOKEN to BackEnd/.env or connect a GitHub access token in the GitHub tab, then try again.';
      throw new Error(`GitHub API rate limit reached. ${credentialHint}`);
    }

    throw new Error(`GitHub request failed (${response.status}): ${message}`);
  }

  const data = await response.json();
  setCached(cacheKey, data);
  return data;
}

async function githubRawFile(owner, repo, branch, path) {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const cacheKey = `raw:${url}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const response = await fetch(url, {
    headers: { 'User-Agent': 'CodePilot-AI' }
  });

  if (!response.ok) {
    throw new Error(`GitHub raw file could not be loaded (${response.status})`);
  }

  const text = await response.text();
  setCached(cacheKey, text);
  return text;
}

function decodeBase64(content) {
  return Buffer.from(content || '', 'base64').toString('utf8');
}

async function exchangeCodeForToken(code) {
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code
    })
  });

  const payload = await response.json();

  if (!response.ok || payload.error) {
    throw new Error(payload.error_description || 'GitHub OAuth failed');
  }

  return payload.access_token;
}

module.exports = {
  decodeBase64,
  exchangeCodeForToken,
  githubRawFile,
  githubRequest
};
