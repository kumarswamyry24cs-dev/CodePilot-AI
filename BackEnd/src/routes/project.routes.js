const express = require('express');
const projectController = require('../controllers/project.controller');
const requireAuth = require('../middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', projectController.listProjects);
router.post('/', projectController.createProject);
router.patch('/:projectId', projectController.updateProject);
router.delete('/:projectId', projectController.removeProject);
router.get('/:projectId/history', projectController.projectHistory);
router.get('/:projectId/analytics', projectController.projectAnalytics);

module.exports = router;
