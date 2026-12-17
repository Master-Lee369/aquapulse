import type { Company, UserProfile } from '../types/aquapulse';

export interface AuthSessionResponse {
  ok: boolean;
  user: UserProfile;
  company: Company;
  error?: string;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

export async function fetchCurrentSession(): Promise<{
  user: UserProfile | null;
  company: Company | null;
}> {
  const res = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'include',
  });
  if (res.status === 401) {
    return { user: null, company: null };
  }
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Unable to verify session.');
  }
  return { user: data.user, company: data.company };
}

export async function loginWithPassword(
  email: string,
  password: string
): Promise<{ user: UserProfile; company: Company }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Invalid email or password.');
  }
  return { user: data.user, company: data.company };
}

export async function registerCompanyAndAdmin(payload: {
  displayName: string;
  email: string;
  password: string;
  companyName: string;
  gstin: string;
  state: string;
  city: string;
  bisLicense: string;
  fssaiLicense: string;
  plantCode: string;
}): Promise<{ user: UserProfile; company: Company }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Registration failed.');
  }
  return { user: data.user, company: data.company };
}

export async function logoutSession(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
  });
}
