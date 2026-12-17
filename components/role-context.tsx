"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  canUse,
  isAppRole,
  type AppRole,
  type Feature,
} from "@/lib/auth/access";

export type { AppRole };

type RoleContextValue = {
  role: AppRole;
  setRole: (role: AppRole) => void;
  can: (feature: Feature) => boolean;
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
    if (!isPreview) return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isAppRole(saved)) setRoleState(saved);
  }, [isPreview]);

  const setRole = useCallback(
    (next: AppRole) => {
      setRoleState(next);
      if (isPreview) {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    },
    [isPreview],
  );

  const value = useMemo(() => {
    const can = (feature: Feature) => canUse(role, feature);
    return {
      role,
      setRole,
      can,
      canEdit: can("edit_projects"),
      isPreview,
    };
  }, [role, setRole, isPreview]);

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
};

export const useAppRole = () => {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useAppRole must be used within RoleProvider");
  }
  return ctx;
};

type FeatureGateProps = {
  feature: Feature;
  children: React.ReactNode;
};

export const FeatureGate = ({ feature, children }: FeatureGateProps) => {
  const { can } = useAppRole();
  return can(feature) ? children : null;
};
