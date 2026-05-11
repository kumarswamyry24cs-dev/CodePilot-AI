const { createId, now, read, write } = require('../data/store');

function userProjects(db, userId) {
  return db.projects.filter((project) => project.userId === userId);
}

function listProjects(req, res) {
  const db = read();
  const projects = userProjects(db, req.user.id).map((project) => {
    const reviews = db.reviews.filter((review) => review.projectId === project.id);
    const latestReview = reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

    return {
      ...project,
      reviewCount: reviews.length,
      latestScore: latestReview?.score || null
    };
  });

  return res.json({ projects });
}

function createProject(req, res) {
  const { name, description, language, repository, workspaceId } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'Project name is required' });
  }

  const db = read();

  if (workspaceId) {
    const member = db.workspaceMembers.find((item) => item.workspaceId === workspaceId && item.userId === req.user.id && item.status === 'active');
    if (!member) {
      return res.status(403).json({ message: 'You do not belong to this workspace' });
    }
  }

  const project = {
    id: createId(),
    userId: req.user.id,
    name: name.trim(),
    description: description?.trim() || '',
    language: language || 'javascript',
    workspaceId: workspaceId || null,
    repository: repository || null,
    createdAt: now(),
    updatedAt: now()
  };

  db.projects.push(project);
  write(db);

  return res.status(201).json({ project });
}

function updateProject(req, res) {
  const db = read();
  const project = db.projects.find((item) => item.id === req.params.projectId && item.userId === req.user.id);

  if (!project) {
    return res.status(404).json({ message: 'Project was not found' });
  }

  const { name, description, language, repository } = req.body;

  if (name) project.name = name.trim();
  if (description !== undefined) project.description = description.trim();
  if (language) project.language = language;
  if (repository !== undefined) project.repository = repository;

  project.updatedAt = now();
  write(db);

  return res.json({ project });
}

function projectHistory(req, res) {
  res.set('Cache-Control', 'no-store');
  const db = read();
  const project = db.projects.find((item) => item.id === req.params.projectId && item.userId === req.user.id);

  if (!project) {
    return res.status(404).json({ message: 'Project was not found' });
  }

  const { search = '', language = '', mode = '' } = req.query;
  const searchText = search.toLowerCase();
  const reviews = db.reviews
    .filter((review) => review.projectId === project.id)
    .filter((review) => !language || review.language === language)
    .filter((review) => !mode || review.mode === mode)
    .filter((review) => {
      if (!searchText) return true;
      return [
        review.filePath,
        review.language,
        review.mode,
        review.review,
        review.structuredReview?.summary
      ].filter(Boolean).join(' ').toLowerCase().includes(searchText);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const scores = reviews
    .filter((review) => typeof review.score === 'number')
    .map((review) => ({ score: review.score, createdAt: review.createdAt }));

  return res.json({ project, reviews, scores });
}

function projectAnalytics(req, res) {
  const db = read();
  const project = db.projects.find((item) => item.id === req.params.projectId && item.userId === req.user.id);

  if (!project) {
    return res.status(404).json({ message: 'Project was not found' });
  }

  const reviews = db.reviews.filter((review) => review.projectId === project.id);
  const scoredReviews = reviews.filter((review) => typeof review.score === 'number' || review.scores);
  const average = (items, key) => {
    const values = items
      .map((review) => review.scores?.[key] ?? (key === 'overall' ? review.score : null))
      .filter((value) => typeof value === 'number');

    if (!values.length) return null;
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  };

  const scoreBreakdown = {
    overall: average(scoredReviews, 'overall'),
    security: average(scoredReviews, 'security'),
    maintainability: average(scoredReviews, 'maintainability'),
    performance: average(scoredReviews, 'performance'),
    readability: average(scoredReviews, 'readability'),
    testCoverage: average(scoredReviews, 'testCoverage')
  };

  const scoreTrend = scoredReviews
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((review) => ({
      date: review.createdAt,
      overall: review.scores?.overall ?? review.score ?? null,
      security: review.scores?.security ?? null,
      maintainability: review.scores?.maintainability ?? null,
      performance: review.scores?.performance ?? null,
      readability: review.scores?.readability ?? null,
      testCoverage: review.scores?.testCoverage ?? null
    }));

  const issueCounts = {};
  reviews.forEach((review) => {
    (review.structuredReview?.findings || []).forEach((finding) => {
      const key = finding.category || finding.title || 'general';
      issueCounts[key] = (issueCounts[key] || 0) + 1;
    });
  });

  const commonMistakes = Object.entries(issueCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weeklyReviews = reviews.filter((review) => new Date(review.createdAt).getTime() >= oneWeekAgo);
  const weeklyFindings = weeklyReviews.reduce((sum, review) => sum + (review.structuredReview?.findings?.length || 0), 0);

  const weeklySummary = {
    reviewCount: weeklyReviews.length,
    findingCount: weeklyFindings,
    averageOverall: average(weeklyReviews, 'overall'),
    recommendation: weeklyFindings > 10
      ? 'Prioritize recurring high-risk findings before adding new features.'
      : 'Review volume is manageable. Keep adding tests around changed branches.'
  };

  return res.json({
    analytics: {
      scoreBreakdown,
      scoreTrend,
      commonMistakes,
      weeklySummary,
      totalReviews: reviews.length,
      savedReviews: reviews
    }
  });
}

function removeProject(req, res) {
  const db = read();
  const project = db.projects.find((item) => item.id === req.params.projectId && item.userId === req.user.id);

  if (!project) {
    return res.status(404).json({ message: 'Project was not found' });
  }

  db.projects = db.projects.filter((item) => item.id !== project.id);
  db.reviews = db.reviews.filter((review) => review.projectId !== project.id);
  db.snippets = db.snippets.filter((snippet) => snippet.projectId !== project.id);
  write(db);

  return res.json({ message: 'Project deleted' });
}

module.exports = {
  createProject,
  listProjects,
  projectAnalytics,
  projectHistory,
  removeProject,
  updateProject
};
