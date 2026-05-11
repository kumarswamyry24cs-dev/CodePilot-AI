const configuredApiUrl = import.meta.env.VITE_API_URL;
const API_URLS = configuredApiUrl
  ? [configuredApiUrl]
  : ['http://localhost:3000/api/v1', 'http://127.0.0.1:3000/api/v1'];

async function request(path, options = {}) {
  const token = localStorage.getItem('accessToken');
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  let networkError;
  let parseError;
  let data;

  for (const apiUrl of API_URLS) {
    try {
      response = await fetch(`${apiUrl}${path}`, {
        ...options,
        headers,
        cache: 'no-store',
        body: options.body ? JSON.stringify(options.body) : undefined
      });

      const text = await response.text();
      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        parseError = error;
        if (!response.ok) {
          data = { message: text || response.statusText || `Request failed with status ${response.status}` };
          break;
        }
        response = undefined;
        continue;
      }
      break;
    } catch (error) {
      networkError = error;
    }
  }

  if (!response) {
    const cause = networkError?.message || parseError?.message || '';
    throw new Error(`API server is not reachable. Start the backend on port 3000. ${cause}`.trim());
  }

  if (!response.ok) {
    const details = Array.isArray(data.issues)
      ? data.issues.map((issue) => `${issue.path.replace(/^body\./, '')}: ${issue.message}`).join('; ')
      : '';
    throw new Error(details ? `${data.message}: ${details}` : data.message || `Request failed with status ${response.status}`);
  }

  return data;
}

export const api = {
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  me: () => request('/auth/me'),
  updateProfile: (payload) => request('/auth/profile', { method: 'PATCH', body: payload }),
  changePassword: (payload) => request('/auth/password', { method: 'PATCH', body: payload }),
  projects: () => request('/projects'),
  createProject: (payload) => request('/projects', { method: 'POST', body: payload }),
  updateProject: (projectId, payload) => request(`/projects/${projectId}`, { method: 'PATCH', body: payload }),
  deleteProject: (projectId) => request(`/projects/${projectId}`, { method: 'DELETE' }),
  projectHistory: (projectId, params = {}) => {
    const query = new URLSearchParams(params);
    return request(`/projects/${projectId}/history${query.toString() ? `?${query.toString()}` : ''}`);
  },
  projectAnalytics: (projectId) => request(`/projects/${projectId}/analytics`),
  snippets: () => request('/snippets'),
  createSnippet: (payload) => request('/snippets', { method: 'POST', body: payload }),
  deleteSnippet: (snippetId) => request(`/snippets/${snippetId}`, { method: 'DELETE' }),
  reviewCode: (payload) => request('/ai/get-review', { method: 'POST', body: payload }),
  structuredReview: (payload) => request('/ai/structured-review', { method: 'POST', body: payload }),
  batchReview: (payload) => request('/ai/batch-review', { method: 'POST', body: payload }),
  generateFix: (payload) => request('/ai/generate-fix', { method: 'POST', body: payload }),
  generateTests: (payload) => request('/ai/generate-tests', { method: 'POST', body: payload }),
  connectGithub: (payload) => request('/github/connect', { method: 'POST', body: payload }),
  repositories: () => request('/github/repositories'),
  profileRepositories: (profileUrl) => request(`/github/profile/repositories?url=${encodeURIComponent(profileUrl)}`),
  branches: (owner, repo) => request(`/github/repositories/${owner}/${repo}/branches`),
  files: (owner, repo, branch) => request(`/github/repositories/${owner}/${repo}/files?branch=${encodeURIComponent(branch)}`),
  file: (owner, repo, branch, path) => request(`/github/repositories/${owner}/${repo}/file?branch=${encodeURIComponent(branch)}&path=${encodeURIComponent(path)}`),
  analyzeRepository: (owner, repo, branch) => request(`/github/repositories/${owner}/${repo}/analyze?branch=${encodeURIComponent(branch)}`),
  explainSelection: (owner, repo, payload) => request(`/github/repositories/${owner}/${repo}/explain`, { method: 'POST', body: payload }),
  prDiff: (owner, repo, number) => request(`/github/repositories/${owner}/${repo}/pulls/${number}/diff`),
  prFiles: (owner, repo, number) => request(`/github/repositories/${owner}/${repo}/pulls/${number}/files`),
  workspaces: () => request('/workspaces'),
  createWorkspace: (payload) => request('/workspaces', { method: 'POST', body: payload }),
  workspaceDashboard: (workspaceId) => request(`/workspaces/${workspaceId}/dashboard`),
  inviteMember: (workspaceId, payload) => request(`/workspaces/${workspaceId}/invites`, { method: 'POST', body: payload }),
  acceptInvite: (payload) => request('/workspaces/invites/accept', { method: 'POST', body: payload }),
  updateMemberRole: (workspaceId, memberId, payload) => request(`/workspaces/${workspaceId}/members/${memberId}`, { method: 'PATCH', body: payload })
};
