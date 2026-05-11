const { read } = require('../data/store');

const roleRank = {
  member: 1,
  admin: 2,
  owner: 3
};

function requireWorkspaceRole(minRole = 'member') {
  return (req, res, next) => {
    const workspaceId = req.params.workspaceId || req.body.workspaceId || req.query.workspaceId;

    if (!workspaceId) {
      return res.status(400).json({ message: 'Workspace id is required' });
    }

    const db = read();
    const membership = db.workspaceMembers.find((member) => (
      member.workspaceId === workspaceId && member.userId === req.user.id && member.status === 'active'
    ));

    if (!membership) {
      return res.status(403).json({ message: 'You do not belong to this workspace' });
    }

    if (roleRank[membership.role] < roleRank[minRole]) {
      return res.status(403).json({ message: `${minRole} role is required` });
    }

    req.workspaceMembership = membership;
    return next();
  };
}

module.exports = requireWorkspaceRole;
