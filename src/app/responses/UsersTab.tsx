"use client";

import { useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "@/lib/config";

type SurveyUserRow = {
  id: number;
  username: string;
  display_name: string;
  mobile: string;
  created_at: string;
  disabled: boolean;
};

type UserSort = "name-asc" | "name-desc" | "newest" | "oldest";

function formatDate(value: string) {
  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

export default function UsersTab() {
  const [users, setUsers] = useState<SurveyUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<UserSort>("newest");
  const [actionId, setActionId] = useState<number | null>(null);

  const reload = () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setLoading(true);
    fetch(`${API_BASE_URL}/api/survey-users`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load users");
        return res.json() as Promise<SurveyUserRow[]>;
      })
      .then((data) =>
        setUsers(
          Array.isArray(data)
            ? data.filter(
                (u) =>
                  u.display_name?.toLowerCase() !== "admin@iswot.io" &&
                  !u.username.toLowerCase().includes("admin_iswot") &&
                  !u.username.toLowerCase().startsWith("surveyor_admin"),
              )
            : [],
        ),
      )
      .catch(() => setError("Could not load survey users"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Not signed in");
      setLoading(false);
      return;
    }

    fetch(`${API_BASE_URL}/api/survey-users`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load users");
        return res.json() as Promise<SurveyUserRow[]>;
      })
      .then((data) =>
        setUsers(
          Array.isArray(data)
            ? data.filter(
                (u) =>
                  u.display_name?.toLowerCase() !== "admin@iswot.io" &&
                  !u.username.toLowerCase().includes("admin_iswot") &&
                  !u.username.toLowerCase().startsWith("surveyor_admin"),
              )
            : [],
        ),
      )
      .catch(() => setError("Could not load survey users"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = users;
    if (q) {
      rows = rows.filter(
        (u) =>
          u.display_name.toLowerCase().includes(q) ||
          u.mobile.includes(q) ||
          u.username.toLowerCase().includes(q),
      );
    }
    rows = [...rows].sort((a, b) => {
      if (sort === "name-asc") return (a.display_name || a.username).localeCompare(b.display_name || b.username);
      if (sort === "name-desc") return (b.display_name || b.username).localeCompare(a.display_name || a.username);
      const ta = new Date(a.created_at).getTime();
      const tb = new Date(b.created_at).getTime();
      return sort === "oldest" ? ta - tb : tb - ta;
    });
    return rows;
  }, [users, query, sort]);

  const disableUser = async (user: SurveyUserRow) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    if (!window.confirm(`Disable ${user.display_name || user.username}?`)) return;
    setActionId(user.id);
    try {
      await fetch(`${API_BASE_URL}/api/survey-users/${user.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      reload();
    } finally {
      setActionId(null);
    }
  };

  if (loading) {
    return <p className="ps-field-records-meta">Loading survey users…</p>;
  }

  if (error) {
    return <p className="ps-field-records-meta text-red-600">{error}</p>;
  }

  return (
    <div className="ps-users-tab">
      <div className="ps-field-records-toolbar">
        <div className="ps-field-records-toolbar-left">
          <span className="ps-field-records-label">Search</span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or mobile…"
            className="ps-users-search"
          />
          <span className="ps-field-records-label">Sort</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as UserSort)}
            className="ps-users-search"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name-asc">A–Z</option>
            <option value="name-desc">Z–A</option>
          </select>
          <span className="ps-field-records-count">{filtered.length} users</span>
        </div>
      </div>

      <p className="ps-field-records-meta">
        Field surveyors registered via sign-in. Admin accounts are not listed here.
      </p>

      <div className="ps-field-records-table-shell">
        <div className="ps-field-records-table-scroll">
          <table className="ps-field-records-table ps-users-table">
            <thead>
              <tr>
                <th scope="col"><span className="ps-th-label">Name</span></th>
                <th scope="col"><span className="ps-th-label">Mobile</span></th>
                <th scope="col"><span className="ps-th-label">Username</span></th>
                <th scope="col"><span className="ps-th-label">Registered</span></th>
                <th scope="col"><span className="ps-th-label">Status</span></th>
                <th scope="col"><span className="ps-th-label">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="ps-field-records-empty">
                    No survey users found.
                  </td>
                </tr>
              ) : (
                filtered.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <span className="ps-cell-text">{user.display_name || "—"}</span>
                    </td>
                    <td>
                      <span className="ps-cell-text">{user.mobile || "—"}</span>
                    </td>
                    <td>
                      <span className="ps-cell-text" title={user.username}>
                        {user.username}
                      </span>
                    </td>
                    <td>
                      <span className="ps-cell-text">{formatDate(user.created_at)}</span>
                    </td>
                    <td>
                      <span className={user.disabled ? "ps-field-records-badge is-muted" : "ps-field-records-badge is-live"}>
                        {user.disabled ? "Disabled" : "Active"}
                      </span>
                    </td>
                    <td>
                      {!user.disabled ? (
                        <button
                          type="button"
                          disabled={actionId === user.id}
                          onClick={() => void disableUser(user)}
                          className="text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                        >
                          {actionId === user.id ? "…" : "Disable"}
                        </button>
                      ) : (
                        <span className="ps-cell-empty">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
