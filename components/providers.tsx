"use client";

import { RoleProvider, type AppRole } from "@/components/role-context";

type ProvidersProps = {
  children: React.ReactNode;
  isPreview?: boolean;
  initialRole?: AppRole;
};

export const Providers = ({
  children,
  isPreview = true,
  initialRole,
}: ProvidersProps) => {
  return (
    <RoleProvider isPreview={isPreview} initialRole={initialRole}>
      {children}
    </RoleProvider>
  );
};
