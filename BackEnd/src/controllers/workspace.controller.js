const { z } = require('zod');
const { createId, now, publicUser, read, write } = require('../data/store');
const { usageForWorkspace } = require('../services/usage.service');

const createWorkspaceSchema = z.object({
  body: z.object({
    name: z.string().min(2),
    description: z.string().optional()
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

const inviteSchema = z.object({
  body: z.object({
    email: z.string().email(),
    role: z.enum(['admin', 'member']).default('member')
  }),
  params: z.object({ workspaceId: z.string().min(1) }),
  query: z.object({}).optional()
});

function workspacePayload(db, workspace, userId) {
  const members = db.workspaceMembers
    .filter((member) => member.workspaceId === workspace.id)
    .map((member) => ({
      ...member,
      user: publicUser(db.users.find((user) => user.id === member.userId))
    }));
  const projects = db.projects.filter((project) => project.workspaceId === workspace.id);
  const reviews = db.reviews.filter((review) => projects.some((project) => project.id === review.projectId));

  return {
    ...workspace,
    members,
    projectCount: projects.length,
    reviewCount: reviews.length,
    usage: usageForWorkspace(workspace.id)
  };
}

function listWorkspaces(req, res) {
  const db = read();
  const workspaceIds = db.workspaceMembers
    .filter((member) => member.userId === req.user.id && member.status === 'active')
    .map((member) => member.workspaceId);
  const workspaces = db.workspaces
    .filter((workspace) => workspaceIds.includes(workspace.id))
    .map((workspace) => workspacePayload(db, workspace, req.user.id));

  return res.json({ workspaces });
}

function createWorkspace(req, res) {
  const { name, description } = req.body;
  const db = read();
  const workspace = {
    id: createId(),
    name: name.trim(),
    description: description?.trim() || '',
    createdBy: req.user.id,
    createdAt: now(),
    updatedAt: now()
  };

  db.workspaces.push(workspace);
  db.workspaceMembers.push({
    id: createId(),
    workspaceId: workspace.id,
    userId: req.user.id,
    role: 'owner',
    status: 'active',
    joinedAt: now()
  });
  write(db);

  return res.status(201).json({ workspace: workspacePayload(db, workspace, req.user.id) });
}

function inviteMember(req, res) {
  const { email, role } = req.body;
  const db = read();
  const workspace = db.workspaces.find((item) => item.id === req.params.workspaceId);

  if (!workspace) {
    return res.status(404).json({ message: 'Workspace was not found' });
  }

  const invitedUser = db.users.find((user) => user.email === email.trim().toLowerCase());
  const invite = {
    id: createId(),
    workspaceId: workspace.id,
    email: email.trim().toLowerCase(),
    role,
    token: createId(),
    invitedBy: req.user.id,
    status: 'pending',
    delivery: 'manual',
    createdAt: now()
  };

  db.workspaceInvites.push(invite);

  if (invitedUser) {
    const existingMember = db.workspaceMembers.find((member) => member.workspaceId === workspace.id && member.userId === invitedUser.id);
    if (!existingMember) {
      db.workspaceMembers.push({
        id: createId(),
        workspaceId: workspace.id,
        userId: invitedUser.id,
        role,
        status: 'active',
        joinedAt: now()
      });
      invite.status = 'accepted';
    }
  }

  write(db);
  const acceptUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/?invite=${encodeURIComponent(invite.token)}`;
  const mailto = `mailto:${invite.email}?subject=${encodeURIComponent(`Workspace invite: ${workspace.name}`)}&body=${encodeURIComponent(`You have been invited to ${workspace.name} as ${invite.role}. Sign in to CodePilot AI and accept this invite token: ${invite.token}\n\nInvite link: ${acceptUrl}`)}`;

  return res.status(201).json({ invite: { ...invite, acceptUrl, mailto } });
}

function acceptInvite(req, res) {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ message: 'Invite token is required' });
  }

  const db = read();
  const invite = db.workspaceInvites.find((item) => item.token === token && item.email === req.user.email);

  if (!invite) {
    return res.status(404).json({ message: 'Invite was not found for this account' });
  }

  invite.status = 'accepted';

  const existingMember = db.workspaceMembers.find((member) => member.workspaceId === invite.workspaceId && member.userId === req.user.id);
  if (!existingMember) {
    db.workspaceMembers.push({
      id: createId(),
      workspaceId: invite.workspaceId,
      userId: req.user.id,
      role: invite.role,
      status: 'active',
      joinedAt: now()
    });
  }

  write(db);
  return res.json({ message: 'Invite accepted' });
}

function updateMemberRole(req, res) {
  const { role } = req.body;
  const db = read();
  const member = db.workspaceMembers.find((item) => item.id === req.params.memberId && item.workspaceId === req.params.workspaceId);

  if (!member) {
    return res.status(404).json({ message: 'Member was not found' });
  }

  if (member.role === 'owner') {
    return res.status(400).json({ message: 'Workspace owner role cannot be changed' });
  }

  member.role = role;
  write(db);

  return res.json({ member });
}

function workspaceDashboard(req, res) {
  const db = read();
  const workspace = db.workspaces.find((item) => item.id === req.params.workspaceId);

  if (!workspace) {
    return res.status(404).json({ message: 'Workspace was not found' });
  }

  const projects = db.projects.filter((project) => project.workspaceId === workspace.id);
  const reviews = db.reviews.filter((review) => projects.some((project) => project.id === review.projectId));
  const members = db.workspaceMembers.filter((member) => member.workspaceId === workspace.id && member.status === 'active');
  const averageScore = reviews.length
    ? Math.round(reviews.reduce((sum, review) => sum + (review.score || review.scores?.overall || 0), 0) / reviews.length)
    : null;
  const findings = reviews.flatMap((review) => review.structuredReview?.findings || []);
  const severityCounts = findings.reduce((totals, finding) => {
    totals[finding.severity] = (totals[finding.severity] || 0) + 1;
    return totals;
  }, {});

  return res.json({
    dashboard: {
      workspace,
      members,
      memberCount: members.length,
      projectCount: projects.length,
      reviewCount: reviews.length,
      averageScore,
      severityCounts,
      recentReviews: reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8),
      usage: usageForWorkspace(workspace.id)
    }
  });
}

module.exports = {
  acceptInvite,
  createWorkspace,
  createWorkspaceSchema,
  inviteMember,
  inviteSchema,
  listWorkspaces,
  updateMemberRole,
  workspaceDashboard
};
