"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";

import {
  ActionForm,
  Field,
  FormStatus,
  IDLE,
  NativeSelect,
  SubmitButton,
  fieldError,
  type ClientActionState,
} from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  assignableRoles,
  canManageMember,
  type Role,
} from "@/lib/workspaces/roles";

import {
  createInviteAction,
  removeMemberAction,
  revokeInviteAction,
  updateMemberAction,
} from "../../actions";

interface Scope {
  workspaceId: string;
  slug: string;
}

function ScopeFields({ scope }: { scope: Scope }) {
  return (
    <>
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
    </>
  );
}

export interface MemberItem {
  id: string;
  displayName: string;
  role: Role;
  canPublish: boolean;
  version: number;
  isSelf: boolean;
}

export function MemberRow({
  scope,
  member,
  actorRole,
}: {
  scope: Scope;
  member: MemberItem;
  actorRole: Role;
}) {
  const [updateState, update, updating] = useActionState<ClientActionState, FormData>(
    updateMemberAction,
    IDLE,
  );
  const [removeState, remove, removing] = useActionState<ClientActionState, FormData>(
    removeMemberAction,
    IDLE,
  );
  const [role, setRole] = useState<Role>(member.role);
  const [confirming, setConfirming] = useState(false);

  const manageable = canManageMember(actorRole, member.role);
  const roles = Array.from(new Set([member.role, ...assignableRoles(actorRole)])).sort(
    (a, b) => ROLES.indexOf(a) - ROLES.indexOf(b),
  );
  const status = removeState.status === "error" ? removeState : updateState;

  return (
    <li className="grid gap-3 py-4" data-testid="member-row" data-member={member.displayName}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold">{member.displayName}</span>
          {member.isSelf ? <span className="text-support text-muted-foreground">(you)</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={member.role === "viewer" ? "outline" : "verified"}>
            {ROLE_LABELS[member.role]}
          </Badge>
          {member.role === "editor" && member.canPublish ? <Badge variant="info">Publisher</Badge> : null}
        </div>
      </div>

      {manageable ? (
        <ActionForm action={update} className="flex flex-wrap items-end gap-3">
          <ScopeFields scope={scope} />
          <input type="hidden" name="memberId" value={member.id} />
          <input type="hidden" name="version" value={member.version} />
          <label className="grid gap-1">
            <span className="text-support text-muted-foreground">Role</span>
            <NativeSelect
              name="role"
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              className="w-40"
              aria-label={`Role for ${member.displayName}`}
            >
              {roles.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="canPublish"
              defaultChecked={member.canPublish}
              disabled={role !== "editor"}
              className="size-4 accent-primary"
            />
            Can publish
          </label>
          <SubmitButton pending={updating} size="sm" variant="outline">
            Save
          </SubmitButton>
        </ActionForm>
      ) : null}

      {manageable || member.isSelf ? (
        <ActionForm action={remove} className="flex items-center gap-2">
          <ScopeFields scope={scope} />
          <input type="hidden" name="memberId" value={member.id} />
          {confirming ? (
            <>
              <SubmitButton pending={removing} size="sm" variant="destructive">
                {member.isSelf ? "Confirm leaving" : `Confirm removing ${member.displayName}`}
              </SubmitButton>
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => setConfirming(true)}
            >
              {member.isSelf ? "Leave workspace" : "Remove"}
            </Button>
          )}
        </ActionForm>
      ) : null}
      <FormStatus state={status} />
    </li>
  );
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-2">
      <label className="text-support font-semibold" htmlFor="invite-link">
        Invitation link
      </label>
      <div className="flex gap-2">
        <Input
          id="invite-link"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          data-testid="invite-link"
        />
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-support text-muted-foreground">
        Shown once. It works for 7 days, only for that email address, and only once.
      </p>
    </div>
  );
}

export function InviteForm({ scope, actorRole }: { scope: Scope; actorRole: Role }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(createInviteAction, IDLE);
  const [role, setRole] = useState<Role>("editor");
  const roles = assignableRoles(actorRole);
  const url = state.status === "success" ? (state.data as { url?: string } | undefined)?.url : undefined;

  return (
    <div className="grid gap-5">
      <ActionForm action={action} className="grid gap-5" noValidate data-testid="invite-form">
        <ScopeFields scope={scope} />
        <FormStatus state={state} />
        <Field
          label="Email address"
          name="email"
          type="email"
          autoComplete="off"
          required
          error={fieldError(state, "email")}
        />
        <Field
          label="Role"
          name="role"
          controlId="invite-role"
          hint={ROLE_DESCRIPTIONS[role]}
          error={fieldError(state, "role")}
        >
          <NativeSelect
            id="invite-role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            aria-label="Role"
          >
            {roles.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="canPublish"
            disabled={role !== "editor"}
            className="size-4 accent-primary"
          />
          Can publish (editors only)
        </label>
        <div>
          <SubmitButton pending={pending} pendingLabel="Creating…">
            Create invitation
          </SubmitButton>
        </div>
      </ActionForm>
      {url ? <CopyLink url={url} /> : null}
    </div>
  );
}

export interface InviteItem {
  id: string;
  emailHint: string;
  role: Role;
  canPublish: boolean;
  status: "pending" | "expired" | "accepted" | "revoked";
  expiresAt: string;
}

const STATUS_VARIANT = {
  pending: "action",
  accepted: "verified",
  expired: "outline",
  revoked: "outline",
} as const;

export function InviteRow({
  scope,
  invite,
  canRevoke,
}: {
  scope: Scope;
  invite: InviteItem;
  canRevoke: boolean;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(revokeInviteAction, IDLE);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid="invite-row">
      <div>
        <p className="font-semibold">{invite.emailHint}</p>
        <p className="text-support text-muted-foreground">
          {ROLE_LABELS[invite.role]}
          {invite.canPublish ? " · publisher" : ""}
          {invite.status === "pending" ? ` · expires ${new Date(invite.expiresAt).toLocaleDateString()}` : ""}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={STATUS_VARIANT[invite.status]}>
          {invite.status[0]?.toUpperCase() + invite.status.slice(1)}
        </Badge>
        {canRevoke && invite.status === "pending" ? (
          <ActionForm action={action}>
            <ScopeFields scope={scope} />
            <input type="hidden" name="inviteId" value={invite.id} />
            <SubmitButton pending={pending} size="sm" variant="ghost" pendingLabel="Revoking…">
              Revoke
            </SubmitButton>
          </ActionForm>
        ) : null}
      </div>
      <FormStatus state={state} className="basis-full" />
    </li>
  );
}
