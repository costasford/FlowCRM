import api, { changeOwnPassword } from '../../utils/apiClient';
import { tokenStorage } from '../../utils/tokenStorage';

// Stands in for the server: answers 401 to any token but the current one.
let valid;
let sent;
const reply = (config, status, data) => {
  const response = { status, data, headers: {}, config };
  return status < 400 ? Promise.resolve(response) : Promise.reject(Object.assign(new Error(`${status}`), { config, response }));
};
const server = async (config) => {
  const token = config.headers.Authorization?.replace('Bearer ', '');
  sent.push(`${config.method} ${config.url} ${token}`);
  return token === valid ? reply(config, 200, { ok: true }) : reply(config, 401, { error: 'Invalid token' });
};

beforeEach(() => {
  sent = [];
  valid = 'old';
  api.defaults.adapter = server;
  tokenStorage.setToken('old');
  tokenStorage.clearSignedOutReason();
  window.history.pushState({}, '', '/FlowCRM/login'); // where no redirect is needed
  jest.spyOn(console, 'error').mockImplementation(() => {}); // jsdom cannot navigate
});
afterEach(() => jest.restoreAllMocks());

test('a request refused for a token that was since replaced is asked again with the new one', async () => {
  valid = 'new';
  api.defaults.adapter = async (config) => {
    tokenStorage.setToken('new'); // arrives while the request is on its way
    return server(config);
  };

  expect(await api.post('/tasks', { title: 'Call' })).toEqual({ ok: true });
  expect(sent).toEqual(['post /tasks old', 'post /tasks new']);
  expect(tokenStorage.getToken()).toBe('new');
});

test('a request refused during a password change waits for the new session', async () => {
  let answer;
  api.defaults.adapter = (config) => {
    if (config.method !== 'put') return server(config);
    valid = 'new'; // the server has saved it; the answer is still travelling
    return new Promise((resolve) => { answer = () => resolve(reply(config, 200, { user: {}, token: 'new' })); });
  };
  const change = changeOwnPassword('u1', { password: 'b', currentPassword: 'a' });
  const list = api.get('/tasks');
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  expect(tokenStorage.getToken()).toBe('old'); // not thrown away meanwhile

  answer();
  await change;
  expect(await list).toEqual({ ok: true });
  expect(sent).toEqual(['get /tasks old', 'get /tasks new']);
});

test('an ended session is forgotten, with the reason kept for the sign-in page', async () => {
  window.history.pushState({}, '', '/FlowCRM/tasks');
  valid = 'something else';

  await expect(api.get('/tasks')).rejects.toMatchObject({ userMessage: 'Invalid token' });
  expect(sent).toHaveLength(1);
  expect(tokenStorage.hasToken()).toBe(false);
  expect(tokenStorage.getSignedOutReason()).toMatch(/signed out/);
});

test('a password change refused because the session ended does not wait for itself', async () => {
  valid = 'something else';
  await expect(changeOwnPassword('u1', { password: 'b', currentPassword: 'a' })).rejects.toMatchObject({ response: { status: 401 } });
  expect(tokenStorage.hasToken()).toBe(false);
});
