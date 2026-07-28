import Link from "next/link";
import { signIn } from "@/auth";
import { SiteHeader } from "@/components/site-header";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isAuthConfigured } from "@/lib/env";
import { cn } from "@/lib/utils";

type SignInPageProps = {
  searchParams?: Promise<{ error?: string }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const ready = isAuthConfigured();
  const params = searchParams ? await searchParams : {};
  const denied = params.error === "AccessDenied";

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              {ready
                ? "Continue with Google to sign up or sign in. Access is invite-only — your Gmail must be on the allowlist. Your username is taken from your Google display name."
                : "Preview mode is open without Google OAuth. Add AUTH_* vars later for allowlisted sign-in."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {denied ? (
              <p
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                role="alert"
              >
                Access not granted. Ask an editor to add your Gmail on the
                Access page.
              </p>
            ) : null}
            {ready ? (
              <form
                action={async () => {
                  "use server";
                  await signIn("google", { redirectTo: "/tracking" });
                }}
              >
                <Button type="submit" className="w-full">
                  Continue with Google
                </Button>
              </form>
            ) : (
              <Link
                href="/tracking"
                className={cn(buttonVariants(), "w-full justify-center")}
              >
                Open tracking preview
              </Link>
            )}
            <Link
              href="/dashboard"
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "w-full justify-center",
              )}
            >
              Dashboard
            </Link>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
