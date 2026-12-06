export interface AccountUser {
  id: number;
  username: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  nightsSurvived: number;
  revenue: number;
  correctDecisions: number;
}

export interface LeaderboardPage {
  page: number;
  limit: number;
  total: number;
  pageCount: number;
  entries: LeaderboardEntry[];
}

export interface PlayerScore {
  nightsSurvived: number;
  revenue: number;
  correctDecisions: number;
}

interface AuthResponse {
  accessToken: string;
  user: AccountUser;
}

const TOKEN_KEY = 'night-shift-access-token';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api').replace(/\/+$/, '');

export class AccountClient {
  private token = localStorage.getItem(TOKEN_KEY);
  private currentUser: AccountUser | null = null;

  get isAuthenticated(): boolean {
    return Boolean(this.token && this.currentUser);
  }

  logout(): void {
    this.token = null;
    this.currentUser = null;
    localStorage.removeItem(TOKEN_KEY);
  }

  async restoreSession(): Promise<AccountUser | null> {
    if (!this.token) return null;
    try {
      this.currentUser = await this.request<AccountUser>('/auth/me');
      return this.currentUser;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) this.logout();
      throw error;
    }
  }

  async register(username: string, password: string): Promise<AccountUser> {
    return this.saveSession(await this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }));
  }

  async login(username: string, password: string): Promise<AccountUser> {
    return this.saveSession(await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }));
  }

  getLeaderboard(page: number): Promise<LeaderboardPage> {
    return this.request<LeaderboardPage>(`/leaderboard?page=${page}&limit=20`, {}, false);
  }

  async submitScore(score: PlayerScore): Promise<boolean> {
    const result = await this.request<{ saved: boolean }>('/leaderboard/score', {
      method: 'POST',
      body: JSON.stringify(score),
    });
    return result.saved;
  }

  private saveSession(response: AuthResponse): AccountUser {
    this.token = response.accessToken;
    this.currentUser = response.user;
    localStorage.setItem(TOKEN_KEY, response.accessToken);
    return response.user;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    authenticated = true,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (authenticated && this.token) headers.set('Authorization', `Bearer ${this.token}`);

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    } catch {
      throw new Error(`Не удалось связаться с API (${API_BASE_URL}). Убедитесь, что сервер запущен и доступен.`);
    }

    const text = await response.text();
    let body: unknown;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        if (response.ok) throw new Error('Сервер вернул некорректный ответ.');
      }
    }

    if (!response.ok) {
      const message = typeof body === 'object' && body !== null && 'message' in body
        ? body.message
        : undefined;
      throw new ApiError(
        Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : `Ошибка сервера (${response.status}).`,
        response.status,
      );
    }
    if (body === undefined) throw new Error('Сервер вернул пустой ответ.');
    return body as T;
  }
}

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}
