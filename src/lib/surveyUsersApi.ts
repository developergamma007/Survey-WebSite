import { API_BASE_URL } from "@/lib/config";

export type SurveyUserRow = {
  id: number;
  username: string;
  display_name: string;
  mobile: string;
  created_at: string;
  disabled: boolean;
};

export type PaginatedSurveyUsers = {
  items: SurveyUserRow[];
  total: number;
  limit: number;
  offset: number;
};

export async function fetchSurveyUsersPage(
  token: string,
  params: { limit?: number; offset?: number; q?: string; sort?: string; all?: boolean },
): Promise<PaginatedSurveyUsers> {
  const search = new URLSearchParams();
  if (params.all) {
    search.set("all", "1");
  } else {
    search.set("limit", String(params.limit ?? 50));
    search.set("offset", String(params.offset ?? 0));
  }
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.sort) search.set("sort", params.sort);
  const res = await fetch(`${API_BASE_URL}/api/survey-users?${search}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load users");
  return res.json() as Promise<PaginatedSurveyUsers>;
}

export async function patchSurveyUser(
  token: string,
  userId: number,
  body: { disabled: boolean },
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/survey-users/${userId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to update user");
}

export async function deleteSurveyUser(token: string, userId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/survey-users/${userId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to delete user");
}