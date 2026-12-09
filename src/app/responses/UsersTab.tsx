"use client";

import { useCallback, useEffect, useState } from "react";
import TablePagination from "@/components/TablePagination";
import {
  deleteSurveyUser,
  fetchSurveyUsersPage,
  patchSurveyUser,
  type SurveyUserRow,
} from "@/lib/surveyUsersApi";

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
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState<UserSort>("newest");
  const [actionId, setActionId] = useState<number | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query), 300);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    setOffset(0);
  }, [debouncedQuery, sort, pageSize]);

  const reload = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const page = await fetchSurveyUsersPage(token, {
        limit: pageSize,
        offset,
        q: debouncedQuery,
        sort,
      });
      setUsers(page.items);
      setTotal(page.total);
    } catch {
      setError("Could not load survey users");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, offset, pageSize, sort]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Not signed in");
      setLoading(false);
      return;
    }
    void reload();
  }, [reload]);

  const setUserDisabled = async (user: SurveyUserRow, disabled: boolean) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    const verb = disabled ? "Disable" : "Enable";
    if (!window.confirm(`${verb} ${user.display_name || user.username}?`)) return;
    setActionId(user.id);
    try {
      await patchSurveyUser(token, user.id, { disabled });
      void reload();
    } finally {
      setActionId(null);
    }
  };

  const removeUser = async (user: SurveyUserRow) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    if (
      !window.confirm(
        `Permanently delete ${user.display_name || user.username}? This cannot be undone.`,
      )
    ) {
      return;
    }
    setActionId(user.id);
    try {
      await deleteSurveyUser(token, user.id);
      void reload();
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
          <span className="ps-field-records-count">{total} users</span>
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
              {users.length === 0 && !loading ? (
                <tr>
                  <td colSpan={6} className="ps-field-records-empty">
                    No survey users found.
                  </td>
                </tr>
              ) : loading && users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="ps-field-records-empty">
                    Loading…
                  </td>
                </tr>
              ) : (
                users.map((user) => (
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
                      <div className="flex flex-wrap items-center gap-2">
                        {!user.disabled ? (
                          <button
                            type="button"
                            disabled={actionId === user.id}
                            onClick={() => void setUserDisabled(user, true)}
                            className="text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                          >
                            {actionId === user.id ? "…" : "Disable"}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={actionId === user.id}
                              onClick={() => void setUserDisabled(user, false)}
                              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 disabled:opacity-50"
                            >
                              {actionId === user.id ? "…" : "Enable"}
                            </button>
                            <button
                              type="button"
                              disabled={actionId === user.id}
                              onClick={() => void removeUser(user)}
                              className="text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          total={total}
          offset={offset}
          pageSize={pageSize}
          onPageChange={setOffset}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setOffset(0);
          }}
        />
      </div>
    </div>
  );
}
