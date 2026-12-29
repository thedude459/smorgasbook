"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { CopyLink } from "./copy-link";
import { FormContext } from "./form-context";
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
  quiet = false,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  danger?: boolean;
  /** For what few people came to do. */
  quiet?: boolean;
  children?: ReactNode;
}) {
  const [state, send, isSending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  // Takes the person to the first problem, also when it is folded away.
  useEffect(() => {
    if (!state.fields) return;
    const wrong = form.current?.querySelector<HTMLElement>("[aria-invalid]");
    const folded = wrong?.closest("details");
    if (folded) folded.open = true;
    wrong?.focus();
  }, [state]);
  return (
    <form
      ref={form}
      action={send}
      onSubmit={(event) => {
        // React would empty the form after sending it.
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (!isSending) startTransition(() => send(form));
      }}
    >
      <FormTokenField />
      <FormContext value={state}>{children}</FormContext>
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      <button
        className={danger ? "danger" : quiet ? "quiet" : ""}
        aria-disabled={isSending}
      >
        {isSending ? "One moment…" : submit}
      </button>
      <div role="status">
        {state.done && <p>{state.done}</p>}
        {state.link && <CopyLink link={state.link} />}
      </div>
    </form>
  );
}
