import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  SectionHeader,
  StatusBadge,
  buttonClass,
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  CheckboxField,
  InputField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  ConfirmDialog,
  NotificationToast,
} from "@ecommerce/ui/components/overlays";
import {
  adminApi,
  closeSession,
  errorMessage,
  refreshIdentity,
} from "../../auth/client";
import { useAuth } from "../../auth/context";

type SessionRecord = {
  id: string;
  device: string;
  createdAt: string;
  lastActivity: string;
  expiresAt: string;
  current: boolean;
};

export function AccountPage() {
  const { user } = useAuth();
  const preferences = useQuery({
    queryKey: ["admin", user?.id, "notification-preferences"],
    queryFn: ({ signal }) =>
      adminApi<{ securityNotifications: boolean }>("/account/preferences", {
        signal,
      }),
  });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function update(
    path: string,
    event: FormEvent<HTMLFormElement>,
    fields: string[],
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(
      fields.map((name) => [name, form.get(name)]),
    );
    setPending(true);
    setError("");
    try {
      await adminApi(path, { method: "PATCH", body });
      await refreshIdentity();
      setNotice("Account information saved.");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <PageContainer>
      <PageHeader
        title="My account"
        description="Update your personal information and account preferences."
        actions={
          <Link className={buttonClass} to="/account/security">
            Account security
          </Link>
        }
      />
      <ContentCard className="grid max-w-3xl gap-5">
        <SectionHeader title="Personal information" />
        <form
          className="grid gap-4"
          onSubmit={(event) =>
            void update("/account/profile", event, [
              "firstName",
              "lastName",
              "phone",
              "imageRef",
            ])
          }
        >
          <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="First name"
              name="firstName"
              defaultValue={user?.firstName}
              maxLength={80}
              required
            />
            <InputField
              label="Last name"
              name="lastName"
              defaultValue={user?.lastName}
              maxLength={80}
              required
            />
            <InputField label="Email" value={user?.email ?? ""} readOnly />
            <InputField
              label="Phone"
              name="phone"
              defaultValue={user?.phone}
              maxLength={40}
            />
            <InputField
              label="Profile image reference"
              name="imageRef"
              defaultValue={user?.imageRef}
              maxLength={250}
            />
          </fieldset>
          <Button
            className={primaryClass + " justify-self-start"}
            type="submit"
            disabled={pending}
          >
            Save profile
          </Button>
        </form>
      </ContentCard>
      <ContentCard className="grid max-w-3xl gap-4">
        <SectionHeader
          title="Preferences"
          actions={
            <Link className={buttonClass} to="/settings/appearance">
              Appearance
            </Link>
          }
        />
        {preferences.isPending ? (
          <LoadingState />
        ) : preferences.isError ? (
          <ErrorState title="Preferences unavailable" />
        ) : (
          <CheckboxField
            label="Security notifications"
            checked={preferences.data.securityNotifications}
            disabled={pending}
            onChange={(event) => {
              setPending(true);
              setError("");
              void adminApi("/account/preferences", {
                method: "PUT",
                body: { securityNotifications: event.target.checked },
              })
                .then(() => preferences.refetch())
                .then(() => setNotice("Notification preference saved."))
                .catch((failure) => setError(errorMessage(failure)))
                .finally(() => setPending(false));
            }}
          />
        )}
      </ContentCard>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {notice && (
        <NotificationToast message={notice} onDismiss={() => setNotice("")} />
      )}
    </PageContainer>
  );
}

export function AccountSecurityPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const sessions = useQuery({
    queryKey: ["admin", user?.id, "sessions"],
    queryFn: ({ signal }) =>
      adminApi<SessionRecord[]>("/account/sessions", { signal }),
  });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function revoke(scope: "one" | "other" | "all", id?: string) {
    setPending(true);
    setError("");
    try {
      const { count } = await adminApi<{ count: number }>(
        "/account/sessions/revoke",
        { method: "POST", body: { scope, id } },
      );
      if (scope === "all" || (scope === "one" && id === user?.sessionId)) {
        closeSession("SESSION_EXPIRED");
        void navigate("/login", { replace: true });
        return;
      }
      await sessions.refetch();
      setNotice(`${count} session${count === 1 ? "" : "s"} revoked.`);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }
  async function password(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await adminApi("/auth/password", {
        method: "POST",
        body: {
          currentPassword: fields.get("current"),
          password: fields.get("password"),
        },
      });
      closeSession("SESSION_EXPIRED");
      void navigate("/login", { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <PageContainer>
      <PageHeader
        title="Account security"
        description="Change your password and manage active sessions."
      />
      <ContentCard className="grid max-w-3xl gap-4">
        <SectionHeader
          title="Change password"
          description="Changing your password signs you out of all sessions."
        />
        <form className="grid gap-3" onSubmit={password}>
          <InputField
            name="current"
            label="Current password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
            disabled={pending}
          />
          <InputField
            name="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            disabled={pending}
          />
          <Button
            type="submit"
            className={primaryClass + " justify-self-start"}
            disabled={pending}
          >
            Change password
          </Button>
        </form>
      </ContentCard>
      <ContentCard className="grid gap-4">
        <SectionHeader
          title="Active sessions"
          actions={
            <div className="flex flex-wrap gap-2">
              <ConfirmDialog
                title="Revoke other sessions?"
                trigger={
                  <Button disabled={pending}>Revoke other sessions</Button>
                }
                onConfirm={() => void revoke("other")}
              />
              <ConfirmDialog
                title="Revoke all sessions?"
                trigger={
                  <Button disabled={pending}>Revoke all sessions</Button>
                }
                onConfirm={() => void revoke("all")}
              />
            </div>
          }
        />
        {sessions.isPending ? (
          <LoadingState />
        ) : sessions.isError ? (
          <ErrorState
            title="Sessions unavailable"
            description={errorMessage(sessions.error)}
          />
        ) : !sessions.data.length ? (
          <EmptyState title="No active sessions" />
        ) : (
          <ul className="divide-y">
            {sessions.data.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">
                    {session.device}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Created {new Date(session.createdAt).toLocaleString()} ·
                    Last active{" "}
                    {new Date(session.lastActivity).toLocaleString()} · Expires{" "}
                    {new Date(session.expiresAt).toLocaleString()}
                  </p>
                  {session.current && (
                    <StatusBadge tone="info">This session</StatusBadge>
                  )}
                </div>
                <ConfirmDialog
                  title="Revoke this session?"
                  trigger={<Button disabled={pending}>Revoke session</Button>}
                  onConfirm={() => void revoke("one", session.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </ContentCard>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {notice && (
        <NotificationToast message={notice} onDismiss={() => setNotice("")} />
      )}
    </PageContainer>
  );
}
