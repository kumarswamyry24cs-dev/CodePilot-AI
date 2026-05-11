const express = require('express');
const { z } = require('zod');
const workspaceController = require('../controllers/workspace.controller');
const requireAuth = require('../middleware/auth.middleware');
const requireWorkspaceRole = require('../middleware/workspace-role.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', workspaceController.listWorkspaces);
router.post('/', validate(workspaceController.createWorkspaceSchema), workspaceController.createWorkspace);
router.post('/invites/accept', workspaceController.acceptInvite);
router.get('/:workspaceId/dashboard', requireWorkspaceRole('member'), workspaceController.workspaceDashboard);
router.post('/:workspaceId/invites', requireWorkspaceRole('admin'), validate(workspaceController.inviteSchema), workspaceController.inviteMember);
router.patch(
  '/:workspaceId/members/:memberId',
  requireWorkspaceRole('owner'),
  validate(z.object({
    body: z.object({ role: z.enum(['admin', 'member']) }),
    params: z.object({ workspaceId: z.string().min(1), memberId: z.string().min(1) }),
    query: z.object({}).optional()
  })),
  workspaceController.updateMemberRole
);

module.exports = router;
