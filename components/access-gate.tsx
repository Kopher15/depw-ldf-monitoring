"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppRole } from "@/components/role-context";

type AccessGateProps = {
  children: React.ReactNode;
};

export const AccessGate = ({ children }: AccessGateProps) => {
  const { canEdit } = useAppRole();
  const router = useRouter();

  useEffect(() => {
    if (!canEdit) {
      router.replace("/tracking");
    }
  }, [canEdit, router]);

  if (!canEdit) {
    return (
      <p className="p-6 text-sm text-[var(--portal-muted)]">Redirecting…</p>
    );
  }

  return children;
};
