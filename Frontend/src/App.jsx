import { useEffect, useMemo, useState } from 'react';
import Editor from 'react-simple-code-editor';
import Markdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import prism from 'prismjs';
import 'prismjs/themes/prism-tomorrow.css';
import 'highlight.js/styles/github-dark.css';
import { api } from './api';
import './App.css';

/* eslint-disable react/prop-types */

const starterCode = `function sum(items) {
  let total = 0
  items.forEach(item => total += item.price)
  return total
}`;

const languages = ['javascript', 'typescript', 'python', 'java', 'cpp', 'go', 'sql'];
const frameworkOptions = {
  javascript: [
    { value: 'best-fit', label: 'Best fit', reason: 'Let AI choose Jest or Vitest based on the code style.' },
    { value: 'jest', label: 'Jest', reason: 'Useful for Node.js and React projects that already use Jest-style tests.' },
    { value: 'vitest', label: 'Vitest', reason: 'Useful for Vite projects and fast modern JavaScript unit tests.' }
  ],
  typescript: [
    { value: 'best-fit', label: 'Best fit', reason: 'Let AI choose the closest TypeScript test setup.' },
    { value: 'vitest', label: 'Vitest', reason: 'Fits Vite and modern TypeScript projects with fast test runs.' },
    { value: 'jest', label: 'Jest', reason: 'Fits TypeScript projects already using Jest or ts-jest.' }
  ],
  python: [
    { value: 'pytest', label: 'Pytest', reason: 'The standard practical choice for readable Python unit tests.' }
  ],
  java: [
    { value: 'junit', label: 'JUnit', reason: 'The common Java unit testing framework for service and class tests.' }
  ],
  cpp: [
    { value: 'best-fit', label: 'Best fit', reason: 'Let AI write framework-neutral C++ test guidance unless a project framework is visible.' }
  ],
  go: [
    { value: 'go test', label: 'Go test', reason: 'Go includes this testing tool in the standard toolchain.' }
  ],
  sql: [
    { value: 'sql checks', label: 'SQL checks', reason: 'Best for validating queries, schema assumptions, and edge-case data.' }
  ]
};

const navItems = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'workspaces', label: 'Workspaces' },
  { id: 'projects', label: 'Projects' },
  { id: 'github', label: 'GitHub' },
  { id: 'repoDashboard', label: 'Repository' },
  { id: 'explain', label: 'File explanation' },
  { id: 'review', label: 'Review' },
  { id: 'tests', label: 'Tests' },
  { id: 'history', label: 'History' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'snippets', label: 'Snippets' },
  { id: 'settings', label: 'Settings' }
];

function humanizeText(value = '') {
  return String(value)
    .replace(/[`*_]+/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^test\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
}

function technologyName(item) {
  return typeof item === 'string' ? item : item?.name;
}

function technologyReason(item) {
  return typeof item === 'string' ? `${item} is directly used by this selected file.` : item?.reason;
}

function severityClass(severity = 'low') {
  return `severity ${severity.toLowerCase()}`;
}

function SecurityList({ title, items = [] }) {
  return (
    <div className="security-block">
      <h4>{title}</h4>
      {items.length === 0 ? <p className="muted">No findings reported.</p> : items.map((item, index) => (
        <div className="finding-card compact" key={`${title}-${index}`}>
          <span className={severityClass(item.severity)}>{item.severity || 'info'}</span>
          <strong>{item.type || item.details}</strong>
          <p>{item.details}</p>
          <small>{item.remediation}</small>
        </div>
      ))}
    </div>
  );
}

function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = mode === 'login' ? await api.login(form) : await api.register(form);
      localStorage.setItem('accessToken', response.accessToken);
      localStorage.setItem('refreshToken', response.refreshToken);
      localStorage.setItem('sessionId', response.sessionId);
      onAuth(response.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <p className="eyebrow">CodePilot AI</p>
        <h1>AI code review workspace</h1>
        <p className="muted">Sign in to manage projects, review GitHub repositories, save snippets, and track review quality over time.</p>

        <div className="auth-tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Login</button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Register</button>
        </div>

        <form onSubmit={submit} className="form-grid">
          {mode === 'register' && (
            <label>
              Name
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={loading}>{loading ? 'Please wait...' : mode === 'login' ? 'Login' : 'Create account'}</button>
        </form>
      </section>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  const [projects, setProjects] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [selectedWorkspace, setSelectedWorkspace] = useState('');
  const [workspaceDashboard, setWorkspaceDashboard] = useState(null);
  const [snippets, setSnippets] = useState([]);
  const [history, setHistory] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [repositories, setRepositories] = useState([]);
  const [branches, setBranches] = useState([]);
  const [files, setFiles] = useState([]);
  const [selectedBatchFiles, setSelectedBatchFiles] = useState([]);
  const [batchResult, setBatchResult] = useState(null);
  const [repoDashboard, setRepoDashboard] = useState(null);
  const [repoExplain, setRepoExplain] = useState(null);
  const [repoExplainLoading, setRepoExplainLoading] = useState(false);
  const [repoExplainForm, setRepoExplainForm] = useState({ path: '', startLine: 1, endLine: 80 });
  const [changedFiles, setChangedFiles] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedRepo, setSelectedRepo] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedFile, setSelectedFile] = useState('');
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState(starterCode);
  const [review, setReview] = useState('');
  const [structuredReview, setStructuredReview] = useState(null);
  const [selectedFindingId, setSelectedFindingId] = useState('');
  const [securityMode, setSecurityMode] = useState(false);
  const [fixDraft, setFixDraft] = useState(null);
  const [fixFinding, setFixFinding] = useState(null);
  const [testPlan, setTestPlan] = useState(null);
  const [testFramework, setTestFramework] = useState('best-fit');
  const [historyFilters, setHistoryFilters] = useState({ search: '', language: '', mode: '' });
  const [appliedHistoryFilters, setAppliedHistoryFilters] = useState({ search: '', language: '', mode: '' });
  const [githubToken, setGithubToken] = useState('');
  const [githubProfileUrl, setGithubProfileUrl] = useState('');
  const [prNumber, setPrNumber] = useState('');
  const [projectForm, setProjectForm] = useState({ name: '', description: '' });
  const [workspaceForm, setWorkspaceForm] = useState({ name: '', description: '' });
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'member' });
  const [inviteToken, setInviteToken] = useState('');
  const [lastInvite, setLastInvite] = useState(null);
  const [profileForm, setProfileForm] = useState({ name: '', defaultLanguage: 'javascript', emailReports: true });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
  const [status, setStatus] = useState('');
  const [statusType, setStatusType] = useState('success');
  const [loading, setLoading] = useState(false);

  const selectedRepoParts = selectedRepo ? selectedRepo.split('/') : [];
  const codeLines = useMemo(() => code.split('\n'), [code]);
  const selectedFinding = structuredReview?.findings?.find((finding) => finding.id === selectedFindingId);
  const relevantFrameworks = frameworkOptions[language] || frameworkOptions.javascript;
  const selectedFramework = relevantFrameworks.find((item) => item.value === testFramework) || relevantFrameworks[0];

  const averageScore = useMemo(() => {
    const scored = history.filter((item) => typeof item.score === 'number');
    if (!scored.length) return null;
    return Math.round(scored.reduce((sum, item) => sum + item.score, 0) / scored.length);
  }, [history]);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    if (invite) {
      setInviteToken(invite);
      setView('workspaces');
    }
    if (!token) return;

    api.me()
      .then((response) => {
        setUser(response.user);
        setProfileForm({
          name: response.user.name,
          defaultLanguage: response.user.preferences?.defaultLanguage || 'javascript',
          emailReports: response.user.preferences?.emailReports ?? true
        });
      })
      .catch(() => localStorage.clear());
  }, []);

  useEffect(() => {
    if (!user) return;

    async function loadInitialWorkspace() {
      const [projectResponse, snippetResponse] = await Promise.all([api.projects(), api.snippets()]);
      const workspaceResponse = await api.workspaces();
      setProjects(projectResponse.projects);
      setWorkspaces(workspaceResponse.workspaces);
      setSnippets(snippetResponse.snippets);
      if (workspaceResponse.workspaces[0]) {
        setSelectedWorkspace((current) => current || workspaceResponse.workspaces[0].id);
      }
      if (projectResponse.projects[0]) {
        setSelectedProject((current) => current || projectResponse.projects[0].id);
      }
    }

    loadInitialWorkspace().catch(showError);
  }, [user]);

  useEffect(() => {
    if (!selectedProject) return;
    Promise.all([
      api.projectHistory(selectedProject, appliedHistoryFilters),
      api.projectAnalytics(selectedProject)
    ])
      .then(([historyResponse, analyticsResponse]) => {
        setHistory(historyResponse.reviews);
        setAnalytics(analyticsResponse.analytics);
      })
      .catch(showError);
  }, [selectedProject, appliedHistoryFilters]);

  useEffect(() => {
    if (!selectedWorkspace) return;
    api.workspaceDashboard(selectedWorkspace).then((response) => setWorkspaceDashboard(response.dashboard)).catch(showError);
  }, [selectedWorkspace]);

  useEffect(() => {
    const options = frameworkOptions[language] || frameworkOptions.javascript;
    if (!options.some((item) => item.value === testFramework)) {
      setTestFramework(options[0].value);
    }
  }, [language, testFramework]);

  async function refreshProjectData(filters = historyFilters) {
    if (!selectedProject) return;
    const [historyResponse, analyticsResponse] = await Promise.all([
      api.projectHistory(selectedProject, filters),
      api.projectAnalytics(selectedProject)
    ]);
    setHistory(historyResponse.reviews);
    setAnalytics(analyticsResponse.analytics);
  }

  async function refreshProjects(nextSelectedProject = selectedProject) {
    const projectResponse = await api.projects();
    setProjects(projectResponse.projects);

    if (nextSelectedProject) {
      setSelectedProject(nextSelectedProject);
      return projectResponse.projects.find((project) => project.id === nextSelectedProject);
    }

    if (projectResponse.projects[0]) {
      setSelectedProject(projectResponse.projects[0].id);
      return projectResponse.projects[0];
    }

    setSelectedProject('');
    setHistory([]);
    setAnalytics(null);
    return null;
  }

  async function refreshWorkspaces(nextSelectedWorkspace = selectedWorkspace) {
    const workspaceResponse = await api.workspaces();
    setWorkspaces(workspaceResponse.workspaces);

    const nextWorkspace = workspaceResponse.workspaces.find((workspace) => workspace.id === nextSelectedWorkspace)
      || workspaceResponse.workspaces[0];
    setSelectedWorkspace(nextWorkspace?.id || '');

    if (nextWorkspace) {
      const dashboardResponse = await api.workspaceDashboard(nextWorkspace.id);
      setWorkspaceDashboard(dashboardResponse.dashboard);
    } else {
      setWorkspaceDashboard(null);
    }
  }

  function logout() {
    localStorage.clear();
    setUser(null);
  }

  function showError(error) {
    setStatusType('error');
    setStatus(error.message || 'Something went wrong');
  }

  function showSuccess(message) {
    setStatusType('success');
    setStatus(message);
  }

  async function createProject(event) {
    event.preventDefault();
    setStatus('');
    setLoading(true);
    try {
      const response = await api.createProject({ ...projectForm, language, workspaceId: selectedWorkspace || null });
      await refreshProjects(response.project.id);
      if (selectedWorkspace) await refreshWorkspaces(selectedWorkspace);
      setProjectForm({ name: '', description: '' });
      showSuccess(`Project "${response.project.name}" created successfully`);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function updateProject(project) {
    const nextName = window.prompt('Project name', project.name);
    if (!nextName) return;

    setStatus('');
    setLoading(true);
    try {
      await api.updateProject(project.id, {
        name: nextName,
        description: project.description,
        language: project.language,
        repository: project.repository
      });
      await refreshProjects(project.id);
      showSuccess('Project updated successfully');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function deleteProject(projectId) {
    if (!window.confirm('Delete this project and its saved reviews?')) return;

    setStatus('');
    setLoading(true);
    try {
      await api.deleteProject(projectId);
      const nextProject = await refreshProjects(projects.find((project) => project.id !== projectId)?.id || '');
      if (selectedWorkspace) await refreshWorkspaces(selectedWorkspace);
      showSuccess(nextProject ? 'Project deleted successfully' : 'Project deleted. Create a new project to continue.');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function connectGithub(event) {
    event.preventDefault();
    setStatus('');
    setLoading(true);
    try {
      const response = await api.connectGithub({ accessToken: githubToken });
      setUser(response.user);
      setGithubToken('');
      setStatus('GitHub connected');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function loadRepositories() {
    setLoading(true);
    setStatus('');
    try {
      const response = await api.repositories();
      setRepositories(response.repositories);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function loadProfileRepositories(event) {
    event.preventDefault();
    setLoading(true);
    setStatus('');
    try {
      const response = await api.profileRepositories(githubProfileUrl);
      setRepositories(response.repositories);
      setBranches([]);
      setFiles([]);
      setSelectedRepo('');
      setSelectedBranch('');
      setSelectedBatchFiles([]);
      showSuccess(`Loaded ${response.repositories.length} public repositories from ${response.profile.username}`);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function chooseRepo(fullName, defaultBranch) {
    const [owner, repo] = fullName.split('/');
    setStatus('');
    setLoading(true);
    setSelectedRepo(fullName);
    setSelectedBranch(defaultBranch);
    setSelectedFile('');
    setSelectedBatchFiles([]);
    setRepoDashboard(null);
    setRepoExplain(null);
    setView('repoDashboard');
    try {
      const [branchResponse, fileResponse] = await Promise.all([
        api.branches(owner, repo),
        api.files(owner, repo, defaultBranch)
      ]);
      setBranches(branchResponse.branches);
      setFiles(fileResponse.files);
      setRepoExplainForm({
        path: fileResponse.files.find((file) => file.type !== 'folder')?.path || '',
        startLine: 1,
        endLine: 80
      });

      try {
        const analysisResponse = await api.analyzeRepository(owner, repo, defaultBranch);
        setRepoDashboard(analysisResponse);
        setRepoExplainForm((current) => ({
          ...current,
          path: analysisResponse.files?.[0]?.path || current.path
        }));
        showSuccess(`Repository dashboard loaded for ${fullName}`);
      } catch (analysisError) {
        showError(analysisError);
      }
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function chooseBranch(branch) {
    const [owner, repo] = selectedRepoParts;
    setSelectedBranch(branch);
    setSelectedFile('');
    setSelectedBatchFiles([]);
    setRepoDashboard(null);
    setRepoExplain(null);
    const response = await api.files(owner, repo, branch);
    setFiles(response.files);
  }

  async function explainRepositorySelection(event) {
    event.preventDefault();
    const [owner, repo] = selectedRepoParts;
    if (!owner || !repo || !repoExplainForm.path) {
      showError(new Error('Choose a repository file and line range first'));
      return;
    }

    setLoading(true);
    setRepoExplainLoading(true);
    setRepoExplain(null);
    setView('explain');
    setStatus('');
    try {
      const response = await api.explainSelection(owner, repo, {
        ...repoExplainForm,
        branch: selectedBranch
      });
      setRepoExplain(response);
      showSuccess(`Explanation ready for ${response.path} lines ${response.startLine}-${response.endLine}`);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
      setRepoExplainLoading(false);
    }
  }

  async function loadFile(path) {
    const [owner, repo] = selectedRepoParts;
    const response = await api.file(owner, repo, selectedBranch, path);
    setSelectedFile(path);
    setCode(response.code);
    setChangedFiles([]);
    setStructuredReview(null);
    setFixDraft(null);
    setView('review');
  }

  function toggleBatchFile(path) {
    setSelectedBatchFiles((current) => (
      current.includes(path)
        ? current.filter((item) => item !== path)
        : [...current, path].slice(0, 8)
    ));
  }

  async function batchReviewSelectedFiles() {
    const [owner, repo] = selectedRepoParts;
    if (!owner || !repo || !selectedBranch || !selectedBatchFiles.length) {
      showError(new Error('Select a repository, branch, and up to 8 files before starting a batch review'));
      return;
    }

    setLoading(true);
    setStatus('');
    setBatchResult(null);
    try {
      const loadedFiles = await Promise.all(
        selectedBatchFiles.map(async (path) => {
          const response = await api.file(owner, repo, selectedBranch, path);
          return { path, code: response.code, language };
        })
      );
      const response = await api.batchReview({
        files: loadedFiles,
        language,
        projectId: selectedProject || null,
        workspaceId: selectedWorkspace || null,
        securityMode
      });
      setBatchResult(response.batch);
      setStructuredReview(response.batch.results[0]?.structuredReview || null);
      setReview(`Batch reviewed ${response.batch.fileCount} files. Average score: ${response.batch.averageScore}`);
      setSelectedFindingId(response.batch.results[0]?.structuredReview?.findings?.[0]?.id || '');
      setChangedFiles(response.batch.results.map((item) => ({
        path: item.path,
        risk: item.structuredReview.riskScore > 60 ? 'high' : item.structuredReview.riskScore > 30 ? 'medium' : 'low',
        notes: item.structuredReview.summary
      })));
      setView('review');
      if (selectedProject) await refreshProjectData(appliedHistoryFilters);
      showSuccess(`Batch review completed for ${response.batch.fileCount} files`);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function loadPullRequestDiff() {
    const [owner, repo] = selectedRepoParts;
    if (!owner || !repo || !prNumber) return;
    const [diffResponse, filesResponse] = await Promise.all([
      api.prDiff(owner, repo, prNumber),
      api.prFiles(owner, repo, prNumber)
    ]);
    setCode(diffResponse.diff);
    setChangedFiles(filesResponse.files);
    setSelectedFile(`PR #${prNumber} diff`);
    setStructuredReview(null);
    setFixDraft(null);
    setView('review');
  }

  async function reviewCode(mode = 'file') {
    setLoading(true);
    setStatus('');
    try {
      const response = await api.structuredReview({
        code,
        language,
        projectId: selectedProject || null,
        workspaceId: selectedWorkspace || null,
        source: selectedFile ? 'github' : 'editor',
        filePath: selectedFile || null,
        mode,
        securityMode,
        changedFiles
      });
      setStructuredReview(response.structuredReview);
      setReview(response.structuredReview.summary);
      setSelectedFindingId(response.structuredReview.findings?.[0]?.id || '');
      setFixDraft(null);
      if (selectedProject) {
        await refreshProjectData();
        await refreshProjects(selectedProject);
      }
      if (selectedWorkspace) {
        await refreshWorkspaces(selectedWorkspace);
      }
      showSuccess('Review completed successfully');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function generateTests() {
    setLoading(true);
    setStatus('');
    try {
      const response = await api.generateTests({
        code,
        language,
        framework: testFramework,
        projectId: selectedProject || null,
        workspaceId: selectedWorkspace || null,
        filePath: selectedFile || null
      });
      setTestPlan(response.tests);
      setView('tests');
      if (selectedProject) {
        refreshProjectData().catch(showError);
      }
      if (selectedWorkspace) refreshWorkspaces(selectedWorkspace).catch(showError);
      showSuccess('Tests generated successfully');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function createWorkspace(event) {
    event.preventDefault();
    setStatus('');
    if (workspaceForm.name.trim().length < 2) {
      showError(new Error('Workspace name must be at least 2 characters'));
      return;
    }
    setLoading(true);
    try {
      const response = await api.createWorkspace(workspaceForm);
      await refreshWorkspaces(response.workspace.id);
      setWorkspaceForm({ name: '', description: '' });
      showSuccess(`Workspace "${response.workspace.name}" created successfully`);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function inviteMember(event) {
    event.preventDefault();
    if (!selectedWorkspace) {
      showError(new Error('Select or create a workspace before inviting a member'));
      return;
    }
    if (!inviteForm.email.trim()) {
      showError(new Error('Invite member email is required'));
      return;
    }
    setStatus('');
    setLoading(true);
    try {
      const response = await api.inviteMember(selectedWorkspace, inviteForm);
      setInviteForm({ email: '', role: 'member' });
      await refreshWorkspaces(selectedWorkspace);
      setLastInvite(response.invite);
      showSuccess(response.invite.status === 'accepted'
        ? 'Member added to workspace successfully'
        : `Invite created successfully. Token: ${response.invite.token}`);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function acceptInvite(event) {
    event.preventDefault();
    setStatus('');
    setLoading(true);
    try {
      await api.acceptInvite({ token: inviteToken });
      setInviteToken('');
      await refreshWorkspaces('');
      showSuccess('Invite accepted successfully');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function changeMemberRole(member, role) {
    setStatus('');
    setLoading(true);
    try {
      await api.updateMemberRole(selectedWorkspace, member.id, { role });
      await refreshWorkspaces(selectedWorkspace);
      showSuccess('Member role updated successfully');
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  async function applyHistoryFilters(event) {
    event.preventDefault();
    setAppliedHistoryFilters(historyFilters);
    await refreshProjectData(historyFilters);
  }

  async function copyTestFile() {
    if (!testPlan?.testFileOutput) return;
    await navigator.clipboard.writeText(testPlan.testFileOutput);
    setStatus('Test file copied');
  }

  async function copyInviteToken() {
    if (!lastInvite?.token) return;
    await navigator.clipboard.writeText(lastInvite.token);
    showSuccess('Invite token copied');
  }

  function downloadTestFile() {
    if (!testPlan?.testFileOutput) return;
    const blob = new Blob([testPlan.testFileOutput], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = testPlan.testFileName || `generated-${language}.test.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function generateFix(finding) {
    setLoading(true);
    setStatus('');
    try {
      const response = await api.generateFix({ code, language, finding });
      setFixFinding(finding);
      setFixDraft(response.fix);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }

  function acceptFix() {
    if (!fixDraft?.fixedCode) return;
    setCode(fixDraft.fixedCode);
    setFixDraft(null);
    setFixFinding(null);
    setStatus('Fix accepted into the editor');
  }

  function rejectFix() {
    setFixDraft(null);
    setFixFinding(null);
    setStatus('Fix rejected');
  }

  async function copyFixedCode() {
    if (!fixDraft?.fixedCode) return;
    await navigator.clipboard.writeText(fixDraft.fixedCode);
    setStatus('Fixed code copied');
  }

  function downloadFixedCode() {
    if (!fixDraft?.fixedCode) return;
    const blob = new Blob([fixDraft.fixedCode], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile && !selectedFile.startsWith('PR #') ? selectedFile.split('/').pop() : `fixed-${language}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function saveSnippet() {
    const title = selectedFile || `${language} snippet`;
    const response = await api.createSnippet({ title, code, language, projectId: selectedProject || null });
    setSnippets([response.snippet, ...snippets]);
    setStatus('Snippet saved');
  }

  async function saveProfile(event) {
    event.preventDefault();
    const response = await api.updateProfile({
      name: profileForm.name,
      preferences: {
        defaultLanguage: profileForm.defaultLanguage,
        emailReports: profileForm.emailReports
      }
    });
    setUser(response.user);
    setStatus('Profile updated');
  }

  async function changePassword(event) {
    event.preventDefault();
    const response = await api.changePassword(passwordForm);
    localStorage.clear();
    setStatus(response.message);
    setUser(null);
  }

  if (!user) {
    return <AuthScreen onAuth={setUser} />;
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="eyebrow">CodePilot AI</p>
          <h2>{user.name}</h2>
          <p className="muted">{user.email}</p>
        </div>
        <nav>
          {navItems.map((item) => (
            <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => setView(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
        <button className="ghost" onClick={logout}>Logout</button>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Workspace</p>
            <h1>{navItems.find((item) => item.id === view)?.label || view}</h1>
          </div>
          <select value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)}>
            <option value="">No project selected</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
          <select value={selectedWorkspace} onChange={(event) => setSelectedWorkspace(event.target.value)}>
            <option value="">Personal workspace</option>
            {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
          </select>
        </header>

        {status && <p className={`status ${statusType === 'error' ? 'status-error' : 'status-success'}`}>{status}</p>}

        {view === 'dashboard' && (
          <section className="grid three">
            <article className="metric">
              <span>{projects.length}</span>
              <p>Projects</p>
            </article>
            <article className="metric">
              <span>{history.length}</span>
              <p>Reviews in active project</p>
            </article>
            <article className="metric">
              <span>{averageScore ?? '--'}</span>
              <p>Average score</p>
            </article>
            <article className="panel wide score-strip">
              {['overall', 'security', 'maintainability', 'performance', 'readability', 'testCoverage'].map((scoreKey) => (
                <div className="score-pill" key={scoreKey}>
                  <span>{analytics?.scoreBreakdown?.[scoreKey] ?? '--'}</span>
                  <small>{scoreKey}</small>
                </div>
              ))}
            </article>
            <article className="panel wide">
              <h3>Recent review history</h3>
              {history.slice(0, 6).map((item) => (
                <div className="row" key={item.id}>
                  <span>{item.filePath || item.language}</span>
                  <strong>{item.score ?? 'No score'}</strong>
                </div>
              ))}
            </article>
          </section>
        )}

        {view === 'projects' && (
          <section className="grid two">
            <form className="panel form-grid" onSubmit={createProject}>
              <h3>Create project</h3>
              <label>Project name<input value={projectForm.name} onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })} /></label>
              <label>Description<textarea value={projectForm.description} onChange={(event) => setProjectForm({ ...projectForm, description: event.target.value })} /></label>
              <label>Language<select value={language} onChange={(event) => setLanguage(event.target.value)}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
              <button className="primary" disabled={loading}>{loading ? 'Creating...' : 'Create project'}</button>
            </form>
            <div className="panel list">
              <h3>Your projects</h3>
              {!projects.length && <p className="muted">No projects yet.</p>}
              {projects.map((project) => (
                <div key={project.id} className={`list-item ${selectedProject === project.id ? 'selected' : ''}`}>
                  <button className="list-main" onClick={() => setSelectedProject(project.id)}>
                    <span>{project.name}</span>
                    <small>{project.language} | {project.reviewCount || 0} reviews</small>
                  </button>
                  <div className="row-actions">
                    <button type="button" onClick={() => updateProject(project)}>Edit</button>
                    <button type="button" className="danger-button" onClick={() => deleteProject(project.id)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {view === 'workspaces' && (
          <section className="grid two">
            <form className="panel form-grid" onSubmit={createWorkspace}>
              <h3>Create workspace</h3>
              <label>Name<input value={workspaceForm.name} onChange={(event) => setWorkspaceForm({ ...workspaceForm, name: event.target.value })} /></label>
              <label>Description<textarea value={workspaceForm.description} onChange={(event) => setWorkspaceForm({ ...workspaceForm, description: event.target.value })} /></label>
              <button className="primary" disabled={loading}>{loading ? 'Creating...' : 'Create workspace'}</button>
            </form>
            <form className="panel form-grid" onSubmit={inviteMember}>
              <h3>Invite member</h3>
              {!selectedWorkspace && <p className="helper-text">Create or select a workspace first. Invites cannot be sent from Personal workspace.</p>}
              <label>Email<input type="email" value={inviteForm.email} onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} /></label>
              <label>Role<select value={inviteForm.role} onChange={(event) => setInviteForm({ ...inviteForm, role: event.target.value })}><option value="member">member</option><option value="admin">admin</option></select></label>
              <button className="primary" disabled={!selectedWorkspace || loading}>{loading ? 'Inviting...' : 'Invite member'}</button>
              {lastInvite && (
                <div className="invite-result">
                  <span>Invite token</span>
                  <code>{lastInvite.token}</code>
                  <div className="row-actions">
                    <button type="button" onClick={copyInviteToken}>Copy token</button>
                    {lastInvite.mailto && <a className="button-link" href={lastInvite.mailto}>Open email draft</a>}
                  </div>
                </div>
              )}
            </form>
            <form className="panel form-grid" onSubmit={acceptInvite}>
              <h3>Accept invite</h3>
              <p className="helper-text">Paste the invite token from the email, or open an invite link and this field will fill automatically.</p>
              <label>Invite token<input value={inviteToken} onChange={(event) => setInviteToken(event.target.value)} /></label>
              <button className="primary" disabled={loading}>Accept invite</button>
            </form>
            <div className="panel">
              <h3>Team review dashboard</h3>
              <div className="grid three">
                <article className="metric"><span>{workspaceDashboard?.memberCount ?? 0}</span><p>Members</p></article>
                <article className="metric"><span>{workspaceDashboard?.projectCount ?? 0}</span><p>Shared projects</p></article>
                <article className="metric"><span>{workspaceDashboard?.averageScore ?? '--'}</span><p>Average score</p></article>
              </div>
              <h3>Members</h3>
              <div className="history-list">
                {(workspaceDashboard?.members || workspaces.find((workspace) => workspace.id === selectedWorkspace)?.members || []).map((member) => (
                  <div className="history-item" key={member.id}>
                    <div>
                      <strong>{member.user?.name || member.user?.email}</strong>
                      <p>{member.user?.email}</p>
                    </div>
                    <div className="history-meta">
                      {member.role === 'owner' ? <span>owner</span> : (
                        <select value={member.role} onChange={(event) => changeMemberRole(member, event.target.value)}>
                          <option value="admin">admin</option>
                          <option value="member">member</option>
                        </select>
                      )}
                      <span>{member.status}</span>
                    </div>
                  </div>
                ))}
              </div>
              <h3>Usage limits</h3>
              {Object.entries(workspaceDashboard?.usage?.limits || {}).map(([key, limit]) => (
                <div className="mistake-row" key={key}>
                  <span>{key}</span>
                  <strong>{workspaceDashboard?.usage?.used?.[key] || 0} / {limit}</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {view === 'github' && (
          <section className="grid two">
            <div className="panel">
              <h3>GitHub connection</h3>
              <p className="muted">{user.hasGithubConnection ? `Connected as ${user.github?.login}` : 'Paste a GitHub fine-grained token with repo read access.'}</p>
              <form className="form-grid" onSubmit={connectGithub}>
                <input placeholder="github_pat_..." value={githubToken} onChange={(event) => setGithubToken(event.target.value)} />
                <button className="primary" disabled={loading}>Connect GitHub</button>
              </form>
              <button className="ghost" onClick={loadRepositories}>Load repositories</button>
            </div>
            <form className="panel form-grid" onSubmit={loadProfileRepositories}>
              <h3>Import by GitHub profile</h3>
              <p className="muted">Paste a profile link to browse public repositories, folders, and files.</p>
              <input placeholder="https://github.com/username" value={githubProfileUrl} onChange={(event) => setGithubProfileUrl(event.target.value)} />
              <button className="primary" disabled={loading || !githubProfileUrl.trim()}>{loading ? 'Loading...' : 'Load profile repositories'}</button>
            </form>
            <div className="panel list">
              <h3>Repositories</h3>
              {repositories.map((repo) => (
                <button key={repo.id} className="list-item" onClick={() => chooseRepo(repo.fullName, repo.defaultBranch)}>
                  <span>{repo.fullName}</span>
                  <small>{repo.language || 'mixed'} | {repo.defaultBranch}</small>
                </button>
              ))}
            </div>
            <div className="panel">
              <h3>Branches and PR review</h3>
              <select value={selectedBranch} onChange={(event) => chooseBranch(event.target.value)}>
                {branches.map((branch) => <option key={branch}>{branch}</option>)}
              </select>
              <div className="inline-form">
                <input placeholder="PR number" value={prNumber} onChange={(event) => setPrNumber(event.target.value)} />
                <button onClick={loadPullRequestDiff}>Load diff</button>
              </div>
              {changedFiles.length > 0 && (
                <div className="changed-file-summary">
                  <strong>{changedFiles.length} changed files loaded</strong>
                  <span>{changedFiles.reduce((sum, file) => sum + file.additions, 0)} additions</span>
                  <span>{changedFiles.reduce((sum, file) => sum + file.deletions, 0)} deletions</span>
                </div>
              )}
            </div>
            <div className="panel list">
              <div className="review-header">
                <div>
                  <h3>Files and folders</h3>
                  <p className="muted">{selectedBatchFiles.length}/8 selected for batch review</p>
                </div>
                <button className="primary" onClick={batchReviewSelectedFiles} disabled={loading || !selectedBatchFiles.length}>
                  {loading ? 'Reviewing...' : 'Batch review'}
                </button>
              </div>
              {files.slice(0, 120).map((file) => (
                <div key={file.sha || file.path} className="list-item file-row">
                  <button className="list-main" disabled={file.type === 'folder'} onClick={() => file.type !== 'folder' && loadFile(file.path)}>
                    <span>{file.type === 'folder' ? `/${file.path}` : file.path}</span>
                    <small>{file.type === 'folder' ? 'folder' : `${file.size} bytes`}</small>
                  </button>
                  {file.type !== 'folder' && (
                    <label className="toolbar-check">
                      <input type="checkbox" checked={selectedBatchFiles.includes(file.path)} onChange={() => toggleBatchFile(file.path)} />
                      Batch
                    </label>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {view === 'repoDashboard' && (
          <section className="repo-dashboard">
            <div className="panel wide">
              <div className="review-header">
                <div>
                  <p className="eyebrow">Repository dashboard</p>
                  <h3>{repoDashboard?.repository?.fullName || selectedRepo || 'Select a repository from GitHub'}</h3>
                </div>
                {repoDashboard?.repository?.url && <a className="button-link" href={repoDashboard.repository.url} target="_blank" rel="noreferrer">Open GitHub</a>}
              </div>
              {!repoDashboard && <p className="muted">Paste a GitHub profile link, load repositories, and select one repository to generate this dashboard.</p>}
            </div>

            {repoDashboard && (
              <>
                <section className="panel">
                  <h3>Project summary</h3>
                  <p>{repoDashboard.analysis.summary}</p>
                  <div className="pill-list">
                    {repoDashboard.analysis.technologies?.map((item) => <span className="insight-pill" key={item}>{item}</span>)}
                  </div>
                </section>
                <section className="panel">
                  <h3>Code quality</h3>
                  <div className="metric compact-metric"><span>{repoDashboard.analysis.codeQuality?.rating ?? '--'}</span><p>Quality score</p></div>
                  <p>{repoDashboard.analysis.codeQuality?.notes}</p>
                  <div className="history-meta">
                    <span>AI likelihood: {repoDashboard.analysis.codeQuality?.aiLikelihood}</span>
                    <span>Human likelihood: {repoDashboard.analysis.codeQuality?.humanLikelihood}</span>
                  </div>
                </section>
                <section className="panel wide">
                  <h3>Project flow map</h3>
                  <div className="flow-map">
                    {repoDashboard.analysis.flow?.map((step) => (
                      <article key={step.id}>
                        <strong>{step.label}</strong>
                        <small>{step.connectsTo?.length ? `Connects to: ${step.connectsTo.join(', ')}` : 'End step'}</small>
                      </article>
                    ))}
                  </div>
                </section>
                <section className="panel">
                  <h3>File roles</h3>
                  <div className="history-list">
                    {repoDashboard.analysis.architecture?.map((item) => (
                      <div className="history-item" key={item.path}>
                        <div>
                          <strong>{item.path}</strong>
                          <p>{item.role}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <form className="panel form-grid" onSubmit={explainRepositorySelection}>
                  <h3>Explain selected code</h3>
                  <label>File<select value={repoExplainForm.path} onChange={(event) => setRepoExplainForm({ ...repoExplainForm, path: event.target.value })}>
                    {files.filter((file) => file.type !== 'folder').slice(0, 160).map((file) => <option key={file.path} value={file.path}>{file.path}</option>)}
                  </select></label>
                  <div className="inline-form">
                    <label>Start line<input type="number" min="1" value={repoExplainForm.startLine} onChange={(event) => setRepoExplainForm({ ...repoExplainForm, startLine: event.target.value })} /></label>
                    <label>End line<input type="number" min="1" value={repoExplainForm.endLine} onChange={(event) => setRepoExplainForm({ ...repoExplainForm, endLine: event.target.value })} /></label>
                  </div>
                  <button className="primary" disabled={loading}>{loading ? 'Explaining...' : 'Explain this section'}</button>
                </form>
              </>
            )}
          </section>
        )}

        {view === 'explain' && (
          <section className="explain-dashboard">
            {repoExplainLoading ? (
              <section className="panel">
                <p className="eyebrow">File explanation</p>
                <h3>Explaining {repoExplainForm.path || 'selected file'}</h3>
                <p className="muted">AI is reading the selected lines and preparing a simple explanation.</p>
              </section>
            ) : !repoExplain ? (
              <section className="panel">
                <h3>No file explanation yet</h3>
                <p className="muted">Select a repository file from the Repository page, choose the line range, and ask AI to explain it.</p>
                <button className="primary" onClick={() => setView('repoDashboard')}>Choose a file</button>
              </section>
            ) : (
              <>
                <section className="panel explain-hero">
                  <p className="eyebrow">File explanation</p>
                  <h3>{repoExplain.path}</h3>
                  <p>{humanizeText(repoExplain.explanation.plainEnglishSummary)}</p>
                  <div className="history-meta">
                    <span>Lines {repoExplain.startLine}-{repoExplain.endLine}</span>
                    <span>{selectedRepo || 'Selected repository'}</span>
                  </div>
                </section>

                <section className="grid two">
                  <article className="panel">
                    <h3>How this file fits</h3>
                    <p>{humanizeText(repoExplain.explanation.linkToProject)}</p>
                  </article>
                  <article className="panel">
                    <h3>Why this part is needed</h3>
                    <p>{humanizeText(repoExplain.explanation.whyNeeded)}</p>
                  </article>
                </section>

                <section className="panel">
                  <h3>Required frameworks</h3>
                  <div className="framework-list">
                    {(repoExplain.explanation.technologies?.length ? repoExplain.explanation.technologies : ['Project code']).map((item) => (
                      <article key={technologyName(item)}>
                        <strong>{technologyName(item)}</strong>
                        <p>{humanizeText(technologyReason(item))}</p>
                      </article>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <h3>Line by line explanation</h3>
                  <div className="line-stack simple">
                    {repoExplain.explanation.lineStack?.map((line) => (
                      <div className="code-line" key={`${line.line}-${line.code}`}>
                        <span>{line.line}</span>
                        <code>{line.code || ' '}</code>
                        <small>{humanizeText(line.explanation)}</small>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </section>
        )}

        {view === 'review' && (
          <section className="review-grid">
            <div className="editor-panel">
              <div className="toolbar">
                <select value={language} onChange={(event) => setLanguage(event.target.value)}>{languages.map((item) => <option key={item}>{item}</option>)}</select>
                <button onClick={() => reviewCode(selectedFile?.startsWith('PR #') ? 'diff' : 'file')} disabled={loading}>{loading ? 'Reviewing...' : 'Review code'}</button>
                <button onClick={generateTests} disabled={loading}>{loading ? 'Working...' : 'Generate tests'}</button>
                <select value={testFramework} onChange={(event) => setTestFramework(event.target.value)}>
                  {relevantFrameworks.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
                <label className="toolbar-check">
                  <input type="checkbox" checked={securityMode} onChange={(event) => setSecurityMode(event.target.checked)} />
                  Security mode
                </label>
                <button onClick={saveSnippet}>Save snippet</button>
              </div>
              <div className="editor-stack">
                <Editor
                  value={code}
                  onValueChange={setCode}
                  highlight={(value) => prism.highlight(value, prism.languages.javascript, 'javascript')}
                  padding={16}
                  className="code-editor"
                />
                <div className="line-map">
                  <h3>Line feedback</h3>
                  {codeLines.map((line, index) => {
                    const lineNumber = index + 1;
                    const lineFindings = structuredReview?.findings?.filter((finding) => Number(finding.line) === lineNumber) || [];
                    return (
                      <button
                        key={`${lineNumber}-${line}`}
                        className={`code-line ${lineFindings.length ? 'has-finding' : ''} ${selectedFinding?.line === lineNumber ? 'selected' : ''}`}
                        onClick={() => lineFindings[0] && setSelectedFindingId(lineFindings[0].id)}
                      >
                        <span>{lineNumber}</span>
                        <code>{line || ' '}</code>
                        {lineFindings.map((finding) => <mark key={finding.id} className={severityClass(finding.severity)}>{finding.severity}</mark>)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="review-panel">
              {!structuredReview && <Markdown rehypePlugins={[rehypeHighlight]}>{review || 'Review output will appear here.'}</Markdown>}

              {structuredReview && (
                <div className="structured-review">
                  <div className="review-header">
                    <div>
                      <p className="eyebrow">PR summary</p>
                      <h3>{structuredReview.summary}</h3>
                    </div>
                    <div className="risk-score">
                      <span>{structuredReview.riskScore}</span>
                      <small>Risk score</small>
                    </div>
                  </div>

                  <div className="merge-box">
                    <strong>{structuredReview.mergeReadiness}</strong>
                    <p>Merge readiness recommendation based on correctness, security, and maintainability risk.</p>
                  </div>

                  <div className="score-grid">
                    {['overall', 'security', 'maintainability', 'performance', 'readability', 'testCoverage'].map((scoreKey) => (
                      <div className="score-card" key={scoreKey}>
                        <strong>{structuredReview.scores?.[scoreKey] ?? '--'}</strong>
                        <span>{scoreKey}</span>
                        <div className="bar"><i style={{ width: `${structuredReview.scores?.[scoreKey] || 0}%` }} /></div>
                      </div>
                    ))}
                  </div>

                  <div className="panel-inner">
                    <h3>Test coverage recommendation</h3>
                    <p>{structuredReview.testCoverageRecommendation || 'Generate unit tests and cover failure paths before shipping.'}</p>
                  </div>

                  <div className="changed-files">
                    <h3>Changed files</h3>
                    {batchResult && <p className="muted">Batch average score: {batchResult.averageScore} across {batchResult.fileCount} files.</p>}
                    {(structuredReview.changedFiles?.length ? structuredReview.changedFiles : changedFiles).map((file) => (
                      <div className="changed-file" key={file.path}>
                        <div>
                          <strong>{file.path}</strong>
                          <p>{file.notes || file.status || 'Changed file'}</p>
                        </div>
                        <span>{file.risk || `${file.additions || 0}+ / ${file.deletions || 0}-`}</span>
                      </div>
                    ))}
                  </div>

                  <div className="issue-layout">
                    <div className="issue-list">
                      <h3>Issue navigator</h3>
                      {structuredReview.findings?.length === 0 && <p className="muted">No line-level issues returned.</p>}
                      {structuredReview.findings?.map((finding) => (
                        <button
                          key={finding.id}
                          className={`finding-card ${selectedFindingId === finding.id ? 'active' : ''}`}
                          onClick={() => setSelectedFindingId(finding.id)}
                        >
                          <span className={severityClass(finding.severity)}>{finding.severity}</span>
                          <strong>{finding.title}</strong>
                          <small>{finding.filePath} : line {finding.line}</small>
                        </button>
                      ))}
                    </div>

                    <div className="issue-detail">
                      {selectedFinding ? (
                        <>
                          <span className={severityClass(selectedFinding.severity)}>{selectedFinding.severity}</span>
                          <h3>{selectedFinding.title}</h3>
                          <p>{selectedFinding.comment}</p>
                          <strong>Suggested replacement</strong>
                          <pre>{selectedFinding.suggestedReplacement || 'No direct replacement provided.'}</pre>
                          <strong>Remediation</strong>
                          <p>{selectedFinding.remediation}</p>
                          <button className="primary" onClick={() => generateFix(selectedFinding)} disabled={loading}>
                            {loading ? 'Generating...' : 'Generate fix'}
                          </button>
                        </>
                      ) : (
                        <p className="muted">Select an issue to see the exact line comment and remediation.</p>
                      )}
                    </div>
                  </div>

                  <div className="security-grid">
                    <SecurityList title="OWASP issues" items={structuredReview.security?.owasp} />
                    <SecurityList title="Secret detection" items={structuredReview.security?.secrets} />
                    <SecurityList title="Dependency risks" items={structuredReview.security?.dependencies} />
                    <SecurityList title="Auth flaws" items={structuredReview.security?.authentication} />
                  </div>

                  {structuredReview.security?.remediation?.length > 0 && (
                    <div className="panel-inner">
                      <h3>Security remediation plan</h3>
                      {structuredReview.security.remediation.map((step, index) => <p key={step}>{index + 1}. {step}</p>)}
                    </div>
                  )}

                  {fixDraft && (
                    <div className="fix-panel">
                      <div className="review-header">
                        <div>
                          <p className="eyebrow">AI fix generator</p>
                          <h3>{fixFinding?.title}</h3>
                        </div>
                        <div className="inline-form">
                          <button onClick={acceptFix}>Accept</button>
                          <button onClick={rejectFix}>Reject</button>
                          <button onClick={copyFixedCode}>Copy</button>
                          <button onClick={downloadFixedCode}>Download</button>
                        </div>
                      </div>
                      <p>{fixDraft.explanation}</p>
                      <div className="diff-grid">
                        <div>
                          <h4>Current code</h4>
                          <pre>{code}</pre>
                        </div>
                        <div>
                          <h4>Fixed code</h4>
                          <pre>{fixDraft.fixedCode}</pre>
                        </div>
                      </div>
                      <h4>Diff</h4>
                      <pre>{fixDraft.diff}</pre>
                      {fixDraft.testsToRun?.length > 0 && <p className="muted">Tests to run: {fixDraft.testsToRun.join(', ')}</p>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {view === 'snippets' && (
          <section className="panel list">
            <h3>Saved snippets</h3>
            {snippets.map((snippet) => (
              <button key={snippet.id} className="list-item" onClick={() => { setCode(snippet.code); setLanguage(snippet.language); setView('review'); }}>
                <span>{snippet.title}</span>
                <small>{snippet.language}</small>
              </button>
            ))}
          </section>
        )}

        {view === 'tests' && (
          <section className="tests-grid">
            <div className="panel form-grid tests-controls">
              <h3>Testing assistant</h3>
              <label>Language<select value={language} onChange={(event) => setLanguage(event.target.value)}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>Framework<select value={testFramework} onChange={(event) => setTestFramework(event.target.value)}>{relevantFrameworks.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              <p className="helper-text">{selectedFramework.reason}</p>
              <button className="primary" onClick={generateTests} disabled={loading}>{loading ? 'Generating tests...' : 'Generate unit tests'}</button>
              {testPlan && (
                <div className="test-insights">
                  <section>
                    <h3>Generated tests</h3>
                    <div className="test-card-list">
                      {testPlan.unitTests?.map((item) => (
                        <article className="test-card" key={item.name}>
                          <strong>{humanizeText(item.name)}</strong>
                          <p>{humanizeText(item.purpose)}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                  <section>
                    <h3>Missing edge cases</h3>
                    <div className="pill-list">
                      {testPlan.missingEdgeCases?.map((item) => <span className="insight-pill" key={item}>{humanizeText(item)}</span>)}
                    </div>
                  </section>
                  <section>
                    <h3>Untested branches</h3>
                    <div className="test-card-list">
                      {testPlan.untestedBranches?.map((item) => <p className="callout" key={item}>{humanizeText(item)}</p>)}
                    </div>
                  </section>
                </div>
              )}
            </div>
            <div className="panel test-output-panel">
              <div className="review-header">
                <div>
                  <p className="eyebrow">Test file output</p>
                  <h3>{testPlan?.testFileName || 'No test file generated yet'}</h3>
                </div>
                {testPlan && (
                  <div className="inline-form">
                    <button onClick={copyTestFile}>Copy</button>
                    <button onClick={downloadTestFile}>Download</button>
                  </div>
                )}
              </div>
              <pre className="output-file">{testPlan?.testFileOutput || 'Generate tests from the current editor content to create a complete test file.'}</pre>
              {testPlan?.commands?.length > 0 && <p className="muted">Run: {testPlan.commands.join(', ')}</p>}
            </div>
          </section>
        )}

        {view === 'history' && (
          <section className="panel">
            <form className="history-filters" onSubmit={applyHistoryFilters}>
              <input placeholder="Search saved reviews" value={historyFilters.search} onChange={(event) => setHistoryFilters({ ...historyFilters, search: event.target.value })} />
              <select value={historyFilters.language} onChange={(event) => setHistoryFilters({ ...historyFilters, language: event.target.value })}>
                <option value="">All languages</option>
                {languages.map((item) => <option key={item}>{item}</option>)}
              </select>
              <select value={historyFilters.mode} onChange={(event) => setHistoryFilters({ ...historyFilters, mode: event.target.value })}>
                <option value="">All modes</option>
                <option value="file">File reviews</option>
                <option value="diff">PR diffs</option>
                <option value="batch">Batch reviews</option>
                <option value="testing">Testing assistant</option>
              </select>
              <button className="primary">Apply filters</button>
            </form>
            <p className="helper-text">
              Showing {history.length} result{history.length === 1 ? '' : 's'}
              {appliedHistoryFilters.language ? ` for ${appliedHistoryFilters.language}` : ''}
              {appliedHistoryFilters.mode ? ` in ${appliedHistoryFilters.mode} mode` : ''}.
            </p>
            <div className="history-list">
              {!history.length && <p className="muted">No saved reviews match the selected filters.</p>}
              {history.map((item) => (
                <button className="history-item" key={item.id} onClick={() => { setCode(item.code); setLanguage(item.language); setStructuredReview(item.structuredReview || null); setTestPlan(item.testing || null); setView(item.testing ? 'tests' : 'review'); }}>
                  <div>
                    <strong>{item.filePath || item.review || item.language}</strong>
                    <p>{item.structuredReview?.summary || item.review}</p>
                  </div>
                  <div className="history-meta">
                    <span>{item.language}</span>
                    <span>{item.mode}</span>
                    <strong>{item.score ?? '--'}</strong>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {view === 'analytics' && (
          <section className="grid two">
            <div className="panel">
              <h3>Score graph</h3>
              <div className="trend-chart">
                {analytics?.scoreTrend?.map((point, index) => (
                  <div className="trend-column" key={`${point.date}-${index}`}>
                    <i style={{ height: `${point.overall || 0}%` }} />
                    <small>{new Date(point.date).toLocaleDateString()}</small>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel">
              <h3>Common mistakes</h3>
              {analytics?.commonMistakes?.map((item) => (
                <div className="mistake-row" key={item.name}>
                  <span>{item.name}</span>
                  <strong>{item.count}</strong>
                </div>
              ))}
            </div>
            <div className="panel wide">
              <h3>Issue trends and weekly improvement summary</h3>
              <div className="grid three">
                <article className="metric">
                  <span>{analytics?.weeklySummary?.reviewCount ?? 0}</span>
                  <p>Reviews this week</p>
                </article>
                <article className="metric">
                  <span>{analytics?.weeklySummary?.findingCount ?? 0}</span>
                  <p>Findings this week</p>
                </article>
                <article className="metric">
                  <span>{analytics?.weeklySummary?.averageOverall ?? '--'}</span>
                  <p>Weekly average score</p>
                </article>
              </div>
              <p className="callout">{analytics?.weeklySummary?.recommendation || 'Run reviews to build a weekly improvement summary.'}</p>
            </div>
          </section>
        )}

        {view === 'settings' && (
          <section className="grid two">
            <form className="panel form-grid" onSubmit={saveProfile}>
              <h3>User profile</h3>
              <label>Name<input value={profileForm.name} onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })} /></label>
              <label>Default language<select value={profileForm.defaultLanguage} onChange={(event) => setProfileForm({ ...profileForm, defaultLanguage: event.target.value })}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="check"><input type="checkbox" checked={profileForm.emailReports} onChange={(event) => setProfileForm({ ...profileForm, emailReports: event.target.checked })} /> Email review reports</label>
              <button className="primary">Save profile</button>
            </form>
            <form className="panel form-grid" onSubmit={changePassword}>
              <h3>Session security</h3>
              <label>Current password<input type="password" value={passwordForm.currentPassword} onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })} /></label>
              <label>New password<input type="password" value={passwordForm.newPassword} onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })} /></label>
              <button className="primary">Change password</button>
            </form>
          </section>
        )}
      </section>
    </main>
  );
}

export default App;
