const { createId, publicUser } = require('../src/data/store');

test('createId returns unique ids', () => {
  expect(createId()).not.toEqual(createId());
});

test('publicUser removes private credentials', () => {
  const user = publicUser({
    id: 'u1',
    name: 'Kumara',
    email: 'kumara@example.com',
    passwordHash: 'secret',
    githubAccessToken: 'github-token'
  });

  expect(user.passwordHash).toBeUndefined();
  expect(user.githubAccessToken).toBeUndefined();
  expect(user.hasGithubConnection).toBe(true);
});
