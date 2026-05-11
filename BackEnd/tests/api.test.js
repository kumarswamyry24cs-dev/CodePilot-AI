const request = require('supertest');
const app = require('../src/app');

async function registerUser(email = `user-${Date.now()}@example.com`) {
  const response = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Test User', email, password: 'password123' });

  return response.body;
}

test('registers a user and returns a token', async () => {
  const response = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'API User', email: `api-${Date.now()}@example.com`, password: 'password123' });

  expect(response.status).toBe(201);
  expect(response.body.accessToken).toBeTruthy();
  expect(response.body.user.email).toContain('@example.com');
});

test('creates a workspace and blocks invite without admin role', async () => {
  const owner = await registerUser(`owner-${Date.now()}@example.com`);
  const member = await registerUser(`member-${Date.now()}@example.com`);

  const workspace = await request(app)
    .post('/api/v1/workspaces')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ name: 'Engineering', description: 'Shared reviews' });

  expect(workspace.status).toBe(201);

  const invite = await request(app)
    .post(`/api/v1/workspaces/${workspace.body.workspace.id}/invites`)
    .set('Authorization', `Bearer ${member.accessToken}`)
    .send({ email: 'new@example.com', role: 'member' });

  expect(invite.status).toBe(403);
});

test('creates a shared project inside a workspace', async () => {
  const owner = await registerUser(`project-owner-${Date.now()}@example.com`);
  const workspace = await request(app)
    .post('/api/v1/workspaces')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ name: 'Platform' });

  const project = await request(app)
    .post('/api/v1/projects')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ name: 'API Review', language: 'javascript', workspaceId: workspace.body.workspace.id });

  expect(project.status).toBe(201);
  expect(project.body.project.workspaceId).toBe(workspace.body.workspace.id);
});
