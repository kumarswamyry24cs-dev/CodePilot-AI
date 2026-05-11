const express = require('express');
const aiController = require("../controllers/ai.controller")
const requireAuth = require('../middleware/auth.middleware')
const asyncHandler = require('../middleware/async.middleware')

const router = express.Router();


router.post("/get-review", requireAuth, asyncHandler(aiController.getReview))
router.post("/structured-review", requireAuth, asyncHandler(aiController.getStructuredReview))
router.post("/batch-review", requireAuth, asyncHandler(aiController.batchReview))
router.post("/generate-fix", requireAuth, asyncHandler(aiController.generateFix))
router.post("/generate-tests", requireAuth, asyncHandler(aiController.generateTests))


module.exports = router;    
