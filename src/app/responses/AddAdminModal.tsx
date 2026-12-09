"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { API_BASE_URL } from "@/lib/config";

type AssemblyOption = { assembly_no: number; assembly_name_en: string | null };

export type SurveyAdminEditTarget = {
  id: number;
  username: string;
  display_name: string;
  mobile: string;
  assembly_no: number | null;
  assembly_nos?: number[];
  admin_role?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  assemblies: AssemblyOption[];
  defaultAssemblyNo: string;
  scopeLocked?: boolean;
  editAdmin?: SurveyAdminEditTarget | null;
};

export default function AddAdminModal({
  open,
  onClose,
  onSaved,
  assemblies,
  defaultAssemblyNo,
  scopeLocked = false,
  editAdmin = null,
}: Props) {
  const [displayName, setDisplayName] = useState("");
  const [mobile, setMobile] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [assemblyNos, setAssemblyNos] = useState<number[]>([]);
  const [adminRole, setAdminRole] = useState<"assembly_admin" | "field_supervisor">("assembly_admin");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = editAdmin != null && editAdmin.id > 0;

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editAdmin) {
      setDisplayName(editAdmin.display_name);
      setMobile(editAdmin.mobile || "");
      setUsername(editAdmin.username);
      setPassword("");
      const nos =
        editAdmin.assembly_nos && editAdmin.assembly_nos.length > 0
          ? [...editAdmin.assembly_nos]
          : editAdmin.assembly_no != null
            ? [editAdmin.assembly_no]
            : [];
      setAssemblyNos(nos);
      setAdminRole(editAdmin.admin_role === "field_supervisor" ? "field_supervisor" : "assembly_admin");
    } else {
      setDisplayName("");
      setMobile("");
      setUsername("");
      setPassword("");
      setAssemblyNos(defaultAssemblyNo ? [Number(defaultAssemblyNo)] : []);
      setAdminRole("assembly_admin");
    }
  }, [open, editAdmin, defaultAssemblyNo]);

  if (!open) return null;

  const submit = async () => {
    setSaving(true);
    setError(null);
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Not signed in");
      setSaving(false);
      return;
    }

    const parseDetail = (data: unknown): string | undefined => {
      if (!data || typeof data !== "object") return undefined;
      const detail = (data as { detail?: unknown }).detail;
      if (typeof detail === "string") return detail;
      return undefined;
    };

    try {
      const payload: Record<string, unknown> = {
        display_name: displayName.trim(),
        mobile: mobile.trim(),
        username: username.trim().toLowerCase(),
        assembly_nos: assemblyNos,
        admin_role: adminRole,
      };
      if (isEdit) {
        if (password.trim()) payload.password = password;
      } else {
        payload.password = password;
      }

      const res = await fetch(
        isEdit
          ? `${API_BASE_URL}/api/survey-admins/${editAdmin.id}`
          : `${API_BASE_URL}/api/survey-admins`,
        {
          method: isEdit ? "PATCH" : "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          parseDetail(data) ?? (isEdit ? "Could not update admin" : "Could not create admin"),
        );
      }
      if (!isEdit) {
        setDisplayName("");
        setMobile("");
        setUsername("");
        setPassword("");
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : isEdit ? "Could not update admin" : "Could not create admin");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ps-admin-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="ps-admin-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-admin-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ps-admin-modal-head">
          <div>
            <h3 id="add-admin-title" className="ps-admin-modal-title">
              {isEdit ? "Edit admin" : "Add admin"}
            </h3>
            <p className="ps-admin-modal-sub">
              {isEdit
                ? "Update this admin’s login, role, and assembly scope."
                : "Create a responses dashboard login for your team."}
            </p>
          </div>
          <button type="button" className="ps-admin-modal-close" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ps-admin-modal-body">
          <label className="ps-admin-modal-field">
            <span>Name</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Full name" />
          </label>
          <label className="ps-admin-modal-field">
            <span>Mobile</span>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
              placeholder="10-digit mobile"
              inputMode="numeric"
            />
          </label>
          <label className="ps-admin-modal-field">
            <span>Login email</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="name@example.com"
              autoComplete="username"
            />
          </label>
          <label className="ps-admin-modal-field">
            <span>Password</span>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder={isEdit ? "Leave blank to keep current password" : "Min. 6 characters"}
              autoComplete="new-password"
            />
          </label>
          <label className="ps-admin-modal-field">
            <span>Role</span>
            <select
              value={adminRole}
              onChange={(e) => setAdminRole(e.target.value as "assembly_admin" | "field_supervisor")}
            >
              <option value="assembly_admin">Assembly admin</option>
              <option value="field_supervisor">Field supervisor</option>
            </select>
          </label>
          <fieldset className="ps-admin-modal-field" disabled={scopeLocked}>
            <legend className="text-xs font-semibold text-slate-600">Assembly scopes</legend>
            <div className="flex flex-wrap gap-2 pt-2">
              {assemblies.map((a) => {
                const checked = assemblyNos.includes(a.assembly_no);
                return (
                  <label key={a.assembly_no} className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setAssemblyNos((prev) =>
                          checked ? prev.filter((n) => n !== a.assembly_no) : [...prev, a.assembly_no],
                        );
                      }}
                    />
                    {a.assembly_name_en || `Assembly ${a.assembly_no}`} ({a.assembly_no})
                  </label>
                );
              })}
            </div>
            {!scopeLocked && assemblyNos.length === 0 ? (
              <p className="text-[10px] text-slate-500 pt-1">Leave all unchecked only for platform-wide admins.</p>
            ) : null}
          </fieldset>
          {error ? <p className="ps-admin-modal-error">{error}</p> : null}
        </div>

        <div className="ps-admin-modal-foot">
          <button type="button" className="ps-admin-modal-btn is-muted" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="ps-admin-modal-btn is-primary" onClick={submit} disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save changes" : "Add admin"}
          </button>
        </div>
      </div>
    </div>
  );
}