const express = require('express');
const snippetController = require('../controllers/snippet.controller');
const requireAuth = require('../middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', snippetController.listSnippets);
router.post('/', snippetController.createSnippet);
router.delete('/:snippetId', snippetController.removeSnippet);

module.exports = router;
