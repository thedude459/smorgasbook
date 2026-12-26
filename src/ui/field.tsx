import { useId, type ComponentProps } from "react";

/** A labelled box to type in. */
export function Field({
  label,
  hint,
  ...input
}: ComponentProps<"input"> & { label: string; hint?: string }) {
  const hintId = useId();
  return (
    <label className="field">
      <span>{label}</span>
      <input required aria-describedby={hint && hintId} {...input} />
      {hint && <small id={hintId}>{hint}</small>}
    </label>
  );
}

/** A labelled box for several lines. */
export function TextArea({
  label,
  hint,
  ...textarea
}: ComponentProps<"textarea"> & { label: string; hint?: string }) {
  const hintId = useId();
  return (
    <label className="field">
      <span>{label}</span>
      <textarea aria-describedby={hint && hintId} {...textarea} />
      {hint && <small id={hintId}>{hint}</small>}
    </label>
  );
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
