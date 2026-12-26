"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import { CopyLink } from "./copy-link";
import type { FormState } from "./form-state";
import { FormTokenField } from "./form-token";

/**
 * A form that keeps what someone typed when it cannot be saved. It also works
 * before the page's scripts have loaded.
 */
export function Form({
  action,
  submit,
  danger = false,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  danger?: boolean;
  children?: ReactNode;
}) {
  const [state, send, isSending] = useActionState(action, {});
  return (
    <form
      action={send}
      onSubmit={(event) => {
        // React would empty the form after sending it.
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (!isSending) startTransition(() => send(form));
      }}
    >
      <FormTokenField />
      {children}
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      <button className={danger ? "danger" : ""} aria-disabled={isSending}>
        {isSending ? "One moment…" : submit}
      </button>
      <div role="status">
        {state.done && <p>{state.done}</p>}
        {state.link && <CopyLink link={state.link} />}
      </div>
    </form>
  );
}
