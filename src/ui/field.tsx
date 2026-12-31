"use client";

import {
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { FormContext, useMarks, useSent } from "./form-context";

interface Hint {
  hint?: string;
}

interface Words extends Hint {
  label: string;
}

/** A labelled box to type in. */
export function Field({
  label,
  hint,
  ...input
}: ComponentProps<"input"> & Words) {
  const { typed, error, describe } = useField(input.name, hint);
  return (
    <Labelled {...{ label, hint, error, describe }}>
      <input
        required
        {...input}
        {...describe.box}
        defaultValue={typed ?? input.defaultValue}
      />
    </Labelled>
  );
}

/** A labelled box for several lines. */
export function TextArea({
  label,
  hint,
  ...textarea
}: ComponentProps<"textarea"> & Words) {
  const { typed, error, describe } = useField(textarea.name, hint);
  return (
    <Labelled {...{ label, hint, error, describe }}>
      <textarea
        {...textarea}
        {...describe.box}
        defaultValue={typed ?? textarea.defaultValue}
      />
    </Labelled>
  );
}

/** A labelled choice from a list. */
export function Select({
  label,
  hint,
  ...select
}: ComponentProps<"select"> & Words) {
  const { typed, error, describe } = useField(select.name, hint);
  return (
    <Labelled {...{ label, hint, error, describe }}>
      <select
        {...select}
        {...describe.box}
        defaultValue={typed ?? select.defaultValue}
      />
    </Labelled>
  );
}

/** Something the page knows, that must stay the same until it is saved. */
export function HiddenField({ name, value }: { name: string; value: string }) {
  const { typed } = useSent(name);
  return <input type="hidden" name={name} value={typed ?? value} />;
}

/** Points out words that were hard to read (IMP-6). */
export function Mark({ id }: { id: string }) {
  return (
    <p className="mark" id={id}>
      Hard to read. Check this one.
    </p>
  );
}

type Describe = ReturnType<typeof useField>["describe"];

function Labelled({
  label,
  hint,
  error,
  describe,
  children,
}: Words & { error?: string; describe: Describe; children: ReactNode }) {
  return (
    <div className="field">
      <label>
        <span>{label}</span>
        {children}
        {hint && <small id={describe.hint}>{hint}</small>}
      </label>
      {describe.isMarked && <Mark id={describe.mark} />}
      {error && (
        <p className="error" id={describe.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Ties a box to its hint and its problem, for people who cannot see them. */
function useField(name: string | undefined, hint: string | undefined) {
  const id = useId();
  const { typed, error } = useSent(name);
  const isMarked = useMarks(name).length > 0;
  const ids = {
    hint: `${id}-hint`,
    error: `${id}-error`,
    mark: `${id}-mark`,
  };
  const about = [
    error && ids.error,
    isMarked && ids.mark,
    hint && ids.hint,
  ].filter(Boolean);
  const box = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": about.join(" ") || undefined,
  };
  return { typed, error, describe: { ...ids, box, isMarked } };
}

export function EmailField() {
  return (
    <Field
      label="Email address"
      name="email"
      type="email"
      autoComplete="username"
    />
  );
}

export function PasswordField({ label = "Password" }: { label?: string }) {
  return (
    <Field
      label={label}
      name="password"
      type="password"
      autoComplete="current-password"
    />
  );
}

export function NewPasswordField({ label = "New password" }) {
  return (
    <Field
      label={label}
      name="newPassword"
      type="password"
      autoComplete="new-password"
      minLength={12}
      maxLength={200}
      hint="At least 12 characters. Three or four words work well."
    />
  );
}

/** For a code from an authenticator app, or one that replaces it (ACC-10). */
export function CodeField({ hint, ...input }: ComponentProps<"input"> & Hint) {
  return (
    <Field
      label="Code"
      name="code"
      autoComplete="one-time-code"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={200}
      hint={hint}
      {...input}
    />
  );
}

/** Asks for a code only once the server says that this person needs one. */
export function CodeFieldIfNeeded() {
  const { needsCode } = useContext(FormContext);
  // Stays after a wrong code, when the server says only what was wrong.
  const [isShown, setIsShown] = useState(false);
  if (needsCode && !isShown) setIsShown(true);
  if (!isShown) return null;
  return (
    <CodeField
      hint="From your authenticator app, or one of your backup codes."
      // Not required, because someone may correct the email address instead.
      required={false}
      autoFocus
    />
  );
}

/** What everyone fills in to create their account. */
export function NewAccountFields() {
  return (
    <>
      <Field
        label="Your name"
        name="name"
        autoComplete="name"
        maxLength={100}
      />
      <EmailField />
      <NewPasswordField label="Choose a password" />
    </>
  );
}
