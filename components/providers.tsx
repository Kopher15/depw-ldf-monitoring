"use client";

import { RoleProvider } from "@/components/role-context";

export const Providers = ({ children }: { children: React.ReactNode }) => {
  return <RoleProvider isPreview>{children}</RoleProvider>;
};
