import Link from "next/link";
import { signIn } from "@/auth";
import { isAuthConfigured } from "@/lib/env";

type SignInPageProps = {
  searchParams?: Promise<{ error?: string }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const ready = isAuthConfigured();
  const params = searchParams ? await searchParams : {};
  const denied = params.error === "AccessDenied";

  return (
    <div className="relative flex min-h-dvh flex-col bg-[var(--portal-bg)] text-[var(--portal-ink)]">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.55]"
        aria-hidden
        style={{
          backgroundImage: `
            radial-gradient(ellipse 80% 55% at 12% 18%, #fff4e8 0%, transparent 55%),
            radial-gradient(ellipse 60% 45% at 88% 82%, #e8eef5 0%, transparent 50%),
            linear-gradient(180deg, #f6f7f9 0%, #eef1f5 100%)
          `,
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        aria-hidden
        style={{
          backgroundImage: `
            linear-gradient(var(--portal-line) 1px, transparent 1px),
            linear-gradient(90deg, var(--portal-line) 1px, transparent 1px)
          `,
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 70% 60% at 50% 40%, black 20%, transparent 75%)",
        }}
      />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <img
            src="/depw-logo.png"
            alt="Department of Engineering and Public Works"
            className="size-9 rounded-full object-cover"
          />
          <div className="leading-tight">
            <p className="text-sm font-semibold">DEPW Planning Division</p>
            <p className="text-[11px] text-[var(--portal-muted)]">
              Cebu City
            </p>
          </div>
        </div>
        <p className="hidden text-xs text-[var(--portal-muted)] sm:block">
          Internal use only
        </p>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface)] shadow-[0_24px_60px_-28px_rgba(31,41,55,0.35)] lg:grid-cols-[1.15fr_0.85fr]">
          <section className="relative flex flex-col justify-between gap-10 border-b border-[var(--portal-line)] bg-[linear-gradient(160deg,#1f2937_0%,#2d3a4d_55%,#3b4558_100%)] px-7 py-10 text-white sm:px-10 sm:py-12 lg:border-b-0 lg:border-r lg:border-[var(--portal-line)]">
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              aria-hidden
              style={{
                backgroundImage:
                  "radial-gradient(circle at 80% 20%, #f18a1b66 0%, transparent 40%)",
              }}
            />
            <div className="relative space-y-5">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#f8c98a] uppercase">
                Official portal
              </p>
              <h1 className="font-[family-name:var(--font-display)] text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">
                LDF Monitoring
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-white/75 sm:text-[15px]">
                Track Local Development Fund projects from CPDO endorsement
                through ABC — for Planning Division editors and viewers.
              </p>
            </div>
            <dl className="relative grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] tracking-wide text-white/45 uppercase">
                  Section
                </dt>
                <dd className="mt-1 font-medium text-white/90">
                  Horizontal &amp; Vertical
                </dd>
              </div>
              <div>
                <dt className="text-[11px] tracking-wide text-white/45 uppercase">
                  Access
                </dt>
                <dd className="mt-1 font-medium text-white/90">
                  Invite-only Google sign-in
                </dd>
              </div>
            </dl>
          </section>

          <section className="flex flex-col justify-center px-7 py-10 sm:px-10 sm:py-12">
            <div className="mx-auto w-full max-w-sm space-y-6">
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight">
                  Sign in
                </h2>
                <p className="text-sm leading-relaxed text-[var(--portal-muted)]">
                  {ready
                    ? "Use your allowlisted Google account. Your username syncs from your Google display name."
                    : "Preview mode is open without Google OAuth. Configure AUTH_* on Vercel to enable sign-in."}
                </p>
              </div>

              {denied ? (
                <p
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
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
                  <button
                    type="submit"
                    className="group flex w-full items-center justify-center gap-3 rounded-lg bg-[var(--portal-accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--portal-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)]"
                  >
                    <GoogleMark />
                    Continue with Google
                  </button>
                </form>
              ) : (
                <Link
                  href="/tracking"
                  className="flex w-full items-center justify-center rounded-lg bg-[var(--portal-accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--portal-accent-hover)]"
                >
                  Open tracking preview
                </Link>
              )}

              <p className="text-center text-[11px] leading-relaxed text-[var(--portal-muted)]">
                Only emails on the Access allowlist can enter. Editors manage
                personnel, projects, and user access.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="relative z-10 px-5 py-4 text-center text-[11px] text-[var(--portal-muted)] sm:px-8">
        Department of Engineering and Public Works · Planning Division
      </footer>
    </div>
  );
}

const GoogleMark = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    className="size-4 shrink-0"
  >
    <path
      fill="#fff"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      opacity=".95"
    />
    <path
      fill="#fff"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      opacity=".85"
    />
    <path
      fill="#fff"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      opacity=".9"
    />
    <path
      fill="#fff"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      opacity=".8"
    />
  </svg>
);
