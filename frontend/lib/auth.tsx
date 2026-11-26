"use client";

/**
 * Phiên đăng nhập phía frontend:
 * - Lưu JWT vào localStorage, tự validate lại bằng GET /auth/me khi mount.
 * - `apiFetch` gắn header Authorization tự động và ném lỗi có thông báo từ backend.
 *
 * Backend: POST /api/auth/register, POST /api/auth/login, GET /api/auth/me
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  clearActiveTripStorage,
  updateActiveTripOwner,
  getGuestToken,
  getActiveTripProgress,
} from "./tripStorage";

async function claimActiveGuestTrip(authToken: string, userId: string) {
  if (typeof window === "undefined") return;
  const active = getActiveTripProgress(userId);
  const itineraryId = active?.itineraryId;
  const guestToken = active?.guestToken || getGuestToken();
  if (!itineraryId || !guestToken) return;

  try {
    await fetch(`${API_BASE_URL}/trips/${itineraryId}/claim`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
        "X-Guest-Token": guestToken,
      },
    });
  } catch (err) {
    console.warn("Không thể đồng bộ chuyến đi tạm vào tài khoản:", err);
  }
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";
const TOKEN_KEY = "tap_token";

export interface UserPreferences {
  weights?: {
    cost: number;
    food: number;
    shopping: number;
    entertainment: number;
  };
  pace?: "slow" | "moderate" | "fast";
  defaultInterests?: string[];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  isEmailVerified?: boolean;
  preferences?: UserPreferences | null;
  createdAt?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  /** true trong lúc đang kiểm tra phiên (gọi /auth/me) */
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    name?: string;
  }) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  setSession: (token: string, user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Lấy token hiện tại (client-only) */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

/**
 * Gọi API backend với Authorization header tự động.
 * `json` — object sẽ được stringify thành body JSON.
 * Ném `Error` với thông báo từ backend nếu HTTP != 2xx.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: { method?: string; json?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  const { method = "GET", json, signal } = options;
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const guestToken = getGuestToken();
  if (guestToken) headers["x-guest-token"] = guestToken;
  if (json !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: json !== undefined ? JSON.stringify(json) : undefined,
    signal,
  });

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    /* response không phải JSON */
  }

  if (!res.ok) {
    // Đính kèm status + payload để caller bắt code cụ thể (VD: MISSING_DAYS)
    const error = new Error(
      (payload && typeof payload.error === "string" && payload.error) ||
        `API lỗi: ${res.status}`
    ) as Error & { status: number; payload: unknown };
    error.status = res.status;
    error.payload = payload;
    throw error;
  }
  return payload as T;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Validate phiên đã lưu (nếu có) bằng GET /auth/me
  useEffect(() => {
    const saved = getToken();
    if (!saved) {
      setLoading(false);
      return;
    }
    setToken(saved);
    let cancelled = false;
    apiFetch<{ data: AuthUser }>("/auth/me")
      .then((res) => {
        if (!cancelled) setUser(res.data);
      })
      .catch(() => {
        // Token hết hạn / không hợp lệ → dọn sạch token và tiến trình lịch trình tạm
        localStorage.removeItem(TOKEN_KEY);
        clearActiveTripStorage();
        if (!cancelled) {
          setToken(null);
          setUser(null);
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("tap:auth-logout"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ data: { token: string; user: AuthUser } }>(
      "/auth/login",
      { method: "POST", json: { email, password } }
    );
    localStorage.setItem(TOKEN_KEY, res.data.token);
    await claimActiveGuestTrip(res.data.token, res.data.user.id);
    updateActiveTripOwner(res.data.user.id);
    setToken(res.data.token);
    setUser(res.data.user);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tap:auth-login", { detail: res.data.user }));
    }
  }, []);

  const register = useCallback(
    async (input: { email: string; password: string; name?: string }) => {
      const res = await apiFetch<{ data: { token: string; user: AuthUser } }>(
        "/auth/register",
        { method: "POST", json: input }
      );
      localStorage.setItem(TOKEN_KEY, res.data.token);
      await claimActiveGuestTrip(res.data.token, res.data.user.id);
      updateActiveTripOwner(res.data.user.id);
      setToken(res.data.token);
      setUser(res.data.user);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("tap:auth-login", { detail: res.data.user }));
      }
    },
    []
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    clearActiveTripStorage();
    setToken(null);
    setUser(null);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tap:auth-logout"));
    }
  }, []);

  const setSession = useCallback((newToken: string, newUser: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    updateActiveTripOwner(newUser.id);
    setToken(newToken);
    setUser(newUser);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tap:auth-login", { detail: newUser }));
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: AuthUser }>("/auth/me");
      if (res?.data) {
        setUser(res.data);
      }
    } catch (err) {
      console.warn("Không làm mới được thông tin người dùng:", err);
    }
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, login, register, logout, refreshUser, setSession }),
    [user, token, loading, login, register, logout, refreshUser, setSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Hook đọc phiên hiện tại — phải dùng trong component nằm trong AuthProvider */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải dùng trong <AuthProvider>");
  return ctx;
}
