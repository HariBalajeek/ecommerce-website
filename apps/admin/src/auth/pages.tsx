import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { Layers3 } from "lucide-react";
import {
  Button,
  ContentCard,
  LoadingState,
  primaryClass,
} from "@ecommerce/ui/components/page";
import { InputField, ValidationMessage } from "@ecommerce/ui/components/fields";
import { useAuth } from "./context";
import { errorMessage, publicApi, signIn } from "./client";

function AuthLayout({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8">
      <ContentCard className="grid w-full max-w-md gap-5 p-6 sm:p-8">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
            <Layers3 size={18} />
          </span>{" "}
          Commerce Administration
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
        </div>
        {children}
      </ContentCard>
    </main>
  );
}

export function AuthPage({
  mode,
}: {
  mode: "login" | "forgot" | "reset" | "invite";
}) {
  const { user, loading, reason } = useAuth();
  const location = useLocation();
  const navigation = location.state as {
    next?: unknown;
    reason?: string;
  } | null;
  const next =
    typeof navigation?.next === "string" && /^\/(?!\/)/.test(navigation.next)
      ? navigation.next
      : "/";
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [linkToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  if (mode === "login" && loading)
    return (
      <AuthLayout title="Sign in" summary="Checking your session.">
        <LoadingState />
      </AuthLayout>
    );
  if (mode === "login" && user) return <Navigate to={next} replace />;
  const recovery = mode === "reset" || mode === "invite";
  const status = reason ?? navigation?.reason;
  const title = {
    login: "Sign in",
    forgot: "Reset your password",
    reset: "Choose a new password",
    invite: "Accept your invitation",
  }[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      if (mode === "login")
        await signIn(
          String(fields.get("email")),
          String(fields.get("password")),
        );
      else if (mode === "forgot") {
        await publicApi("/auth/forgot-password", {
          email: fields.get("email"),
        });
        setNotice(
          "If the address is eligible, a password reset message will be issued.",
        );
      } else {
        await publicApi(
          mode === "reset" ? "/auth/reset-password" : "/auth/accept-invitation",
          { token: linkToken, password: fields.get("password") },
        );
        setNotice(
          mode === "reset"
            ? "Password updated. You can now sign in."
            : "Invitation accepted. You can now sign in.",
        );
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title={title}
      summary={
        mode === "login"
          ? "Use your staff account to access the workspace."
          : "Manage access to your administration account."
      }
    >
      {mode === "login" && status === "ACCOUNT_DISABLED" && (
        <ValidationMessage>
          Account access has been disabled. Contact your administrator.
        </ValidationMessage>
      )}
      {mode === "login" && status === "SESSION_EXPIRED" && (
        <p role="status" className="text-sm text-warning">
          Your session expired. Sign in again to continue.
        </p>
      )}
      {mode === "login" && status === "DATABASE_UNAVAILABLE" && (
        <ValidationMessage>
          The administration database is unavailable.
        </ValidationMessage>
      )}
      {notice ? (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      ) : (
        <form className="grid gap-4" onSubmit={submit}>
          {!recovery && (
            <InputField
              label="Email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
              disabled={pending}
            />
          )}
          {mode !== "forgot" && (
            <InputField
              label={recovery ? "New password" : "Password"}
              name="password"
              type="password"
              autoComplete={recovery ? "new-password" : "current-password"}
              minLength={recovery ? 12 : undefined}
              maxLength={128}
              required
              disabled={pending}
            />
          )}
          {recovery && !linkToken && (
            <ValidationMessage>
              This link is invalid or expired.
            </ValidationMessage>
          )}
          {error && <ValidationMessage>{error}</ValidationMessage>}
          <Button
            type="submit"
            className={primaryClass}
            disabled={pending || (recovery && !linkToken)}
          >
            {pending ? "Working…" : mode === "forgot" ? "Request reset" : title}
          </Button>
        </form>
      )}
      <Link
        className="text-sm font-medium text-primary underline"
        to={mode === "login" ? "/forgot-password" : "/login"}
      >
        {mode === "login" ? "Forgot password?" : "Return to sign in"}
      </Link>
    </AuthLayout>
  );
}
