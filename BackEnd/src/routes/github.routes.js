const express = require('express');
const githubController = require('../controllers/github.controller');
const requireAuth = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/oauth/start', githubController.oauthStart);
router.get('/oauth/callback', githubController.oauthCallback);

router.use(requireAuth);

router.post('/connect', githubController.connect);
router.delete('/disconnect', githubController.disconnect);
router.get('/repositories', githubController.listRepositories);
router.get('/profile/repositories', githubController.listProfileRepositories);
router.get('/repositories/:owner/:repo/branches', githubController.listBranches);
router.get('/repositories/:owner/:repo/files', githubController.listFiles);
router.get('/repositories/:owner/:repo/file', githubController.getFile);
router.get('/repositories/:owner/:repo/analyze', githubController.analyzeRepository);
router.post('/repositories/:owner/:repo/explain', githubController.explainSelection);
router.get('/repositories/:owner/:repo/pulls/:number/diff', githubController.getPullRequestDiff);
router.get('/repositories/:owner/:repo/pulls/:number/files', githubController.getPullRequestFiles);

module.exports = router;
