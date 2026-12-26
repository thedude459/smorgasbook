"use client";

/** A labelled choice of one file, which refuses one that is too large. */
export function FileField({
  label,
  name,
  accept,
  maxBytes,
}: {
  label: string;
  name: string;
  accept: string;
  maxBytes: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        required
        type="file"
        name={name}
        accept={accept}
        onChange={({ currentTarget: input }) => {
          // Here too, because the server cuts off a large upload unexplained.
          const isTooLarge = (input.files?.[0]?.size ?? 0) > maxBytes;
          input.setCustomValidity(isTooLarge ? "This file is too large." : "");
          input.reportValidity();
        }}
      />
    </label>
  );
}
