"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppRole } from "@/components/role-context";

type AccessGateProps = {
  children: React.ReactNode;
};

export const AccessGate = ({ children }: AccessGateProps) => {
  const { can } = useAppRole();
  const allowed = can("manage_access");
  const router = useRouter();

  useEffect(() => {
    if (!allowed) {
      router.replace("/tracking");
    }
  }, [allowed, router]);

  if (!allowed) {
    return (
      <p className="p-6 text-sm text-[var(--portal-muted)]">Redirecting…</p>
    );
  }

  return children;
};
