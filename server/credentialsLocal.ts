import fs from 'node:fs';
import path from 'node:path';

export interface LocalCredentialsUser {
  id: string;
  primaryEmail: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
}

const STORE_DIR = path.resolve(process.cwd(), '.cache');
const USERS_PATH = path.join(STORE_DIR, 'widway_local_users.json');

function loadUsers(): LocalCredentialsUser[] {
  try {
    if (fs.existsSync(USERS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(USERS_PATH, 'utf8'));
      return Array.isArray(parsed) ? (parsed as LocalCredentialsUser[]) : [];
    }
  } catch {
    // start empty if corrupt
  }
  return [];
}

function saveUsers(users: LocalCredentialsUser[]) {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), 'utf8');
  } catch {
    // non-fatal on read-only runtimes
  }
}

export function getLocalCredentialsUserByEmail(email: string): LocalCredentialsUser | null {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;
  return loadUsers().find((u) => u.primaryEmail.toLowerCase() === cleanEmail) || null;
}

export function createLocalCredentialsUser(input: {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
}): LocalCredentialsUser {
  const cleanEmail = input.email.trim().toLowerCase();
  const users = loadUsers();
  if (users.some((u) => u.primaryEmail.toLowerCase() === cleanEmail)) {
    throw new Error('EMAIL_EXISTS');
  }
  const user: LocalCredentialsUser = {
    id: input.userId,
    primaryEmail: cleanEmail,
    displayName: input.displayName.trim() || cleanEmail.split('@')[0] || 'Developer',
    passwordHash: input.passwordHash,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);
  return user;
}
