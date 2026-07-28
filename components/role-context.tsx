"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type AppRole = "secretary" | "division_head";

type RoleContextValue = {
  role: AppRole;
  setRole: (role: AppRole) => void;
  canEdit: boolean;
  isPreview: boolean;
};

const RoleContext = createContext<RoleContextValue | null>(null);

const STORAGE_KEY = "depw-preview-role";

type RoleProviderProps = {
  children: React.ReactNode;
  /** When auth is live, pass the signed-in role; omit for preview. */
  initialRole?: AppRole;
  isPreview?: boolean;
};

export const RoleProvider = ({
  children,
  initialRole,
  isPreview = true,
}: RoleProviderProps) => {
  const [role, setRoleState] = useState<AppRole>(initialRole ?? "secretary");

  useEffect(() => {
    if (!isPreview || initialRole) return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "secretary" || saved === "division_head") {
      setRoleState(saved);
    }
  }, [isPreview, initialRole]);

  const setRole = useCallback(
    (next: AppRole) => {
      setRoleState(next);
      if (isPreview) {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    },
    [isPreview],
  );

  const value = useMemo(
    () => ({
      role,
      setRole,
      canEdit: role === "secretary",
      isPreview,
    }),
    [role, setRole, isPreview],
  );

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
};

export const useAppRole = () => {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useAppRole must be used within RoleProvider");
  }
  return ctx;
};
