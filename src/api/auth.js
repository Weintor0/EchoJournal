import { request } from './entries';
import { clearSession, getSession, writeSession } from './session';

function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export async function registerUser({ name, surname, email, password }) {
  const user = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name,
      surname,
      email: normalizeEmail(email),
      password,
    }),
  });

  await writeSession({ userId: user.id, token: user.token });

  return user;
}

export async function loginUser({ email, password }) {
  const user = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizeEmail(email),
      password,
    }),
  });

  await writeSession({ userId: user.id, token: user.token });

  return user;
}

export async function getCurrentUser() {
  const session = await getSession();

  if (!session?.userId || !session?.token) {
    if (session?.userId) await clearSession();
    return null;
  }

  try {
    return await request(`/auth/users/${session.userId}`);
  } catch {
    return null;
  }
}

export async function updateProfilePicture(userId, profilePicture) {
  return request(`/auth/users/${userId}/profile-picture`, {
    method: 'PUT',
    body: JSON.stringify({ profilePicture }),
  });
}

export async function logoutUser() {
  await clearSession();
}
