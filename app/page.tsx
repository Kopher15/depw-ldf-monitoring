import { redirect } from "next/navigation";
import { isAuthConfigured } from "@/lib/env";

export default function HomePage() {
  redirect(isAuthConfigured() ? "/signin" : "/tracking");
}
