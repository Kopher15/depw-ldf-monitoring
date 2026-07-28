"use client";

import { createContext, useContext } from "react";
import { RoleProvider, type AppRole } from "@/components/role-context";

export type ShellUser = {
  name: string | null;
  email: string | null;
};

const ShellUserContext = createContext<ShellUser | null>(null);

export const useShellUser = () => useContext(ShellUserContext);

type ProvidersProps = {
  children: React.ReactNode;
  isPreview?: boolean;
  initialRole?: AppRole;
  shellUser?: ShellUser | null;
};

export const Providers = ({
  children,
  isPreview = true,
  initialRole,
  shellUser = null,
}: ProvidersProps) => {
  return (
    <ShellUserContext.Provider value={shellUser}>
      <RoleProvider isPreview={isPreview} initialRole={initialRole}>
        {children}
      </RoleProvider>
    </ShellUserContext.Provider>
  );
};
