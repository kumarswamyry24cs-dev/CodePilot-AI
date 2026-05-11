const { createId, now, read, write } = require('../data/store');

const monthlyLimits = {
  reviews: 250,
  tests: 150,
  githubImports: 200
};

function monthKey(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function trackUsage(userId, workspaceId, type, amount = 1) {
  const db = read();
  db.usageEvents.push({
    id: createId(),
    userId,
    workspaceId: workspaceId || null,
    type,
    amount,
    month: monthKey(),
    createdAt: now()
  });
  write(db);
}

function usageForWorkspace(workspaceId) {
  const db = read();
  const currentMonth = monthKey();
  const events = db.usageEvents.filter((event) => event.workspaceId === workspaceId && event.month === currentMonth);
  const used = events.reduce((totals, event) => {
    totals[event.type] = (totals[event.type] || 0) + event.amount;
    return totals;
  }, {});

  return {
    month: currentMonth,
    limits: monthlyLimits,
    used
  };
}

module.exports = {
  trackUsage,
  usageForWorkspace
};
