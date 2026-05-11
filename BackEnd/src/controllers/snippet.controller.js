const { createId, now, read, write } = require('../data/store');

function listSnippets(req, res) {
  const db = read();
  const snippets = db.snippets
    .filter((snippet) => snippet.userId === req.user.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return res.json({ snippets });
}

function createSnippet(req, res) {
  const { title, code, language, projectId } = req.body;

  if (!title || !code) {
    return res.status(400).json({ message: 'Snippet title and code are required' });
  }

  const db = read();

  if (projectId) {
    const project = db.projects.find((item) => item.id === projectId && item.userId === req.user.id);
    if (!project) {
      return res.status(404).json({ message: 'Project was not found' });
    }
  }

  const snippet = {
    id: createId(),
    userId: req.user.id,
    projectId: projectId || null,
    title: title.trim(),
    code,
    language: language || 'javascript',
    createdAt: now(),
    updatedAt: now()
  };

  db.snippets.push(snippet);
  write(db);

  return res.status(201).json({ snippet });
}

function removeSnippet(req, res) {
  const db = read();
  const snippet = db.snippets.find((item) => item.id === req.params.snippetId && item.userId === req.user.id);

  if (!snippet) {
    return res.status(404).json({ message: 'Snippet was not found' });
  }

  db.snippets = db.snippets.filter((item) => item.id !== snippet.id);
  write(db);

  return res.json({ message: 'Snippet deleted' });
}

module.exports = {
  createSnippet,
  listSnippets,
  removeSnippet
};
