"use client";

import type { ReactNode } from "react";
import { Form } from "../../../../../../ui/form";
import type { FormState } from "../../../../../../ui/form-state";
import { useHasScripts } from "../../../../../../ui/use-has-scripts";
import { savePhoto } from "../../../../../actions";
import { PICTURES, preparePhoto } from "../../../../prepare-picture";

/** Makes a photo smaller in the browser, and saves it with the recipe. */
export function PhotoForm({
  submit,
  children,
}: {
  submit: string;
  children: ReactNode;
}) {
  const hasScripts = useHasScripts();

  async function send(state: FormState, form: FormData): Promise<FormState> {
    const photo = await preparePhoto(form.get("photo") as File);
    if (typeof photo === "string") return { error: photo };
    form.set("photo", photo.photo);
    form.set("small", photo.small);
    return savePhoto(state, form);
  }

  return (
    <Form action={hasScripts ? send : savePhoto} submit={submit}>
      {children}
      <label className="field">
        <span>A photo</span>
        <input required type="file" name="photo" accept={PICTURES} />
      </label>
      <noscript>
        <p>Adding photos needs JavaScript, which is off in your browser.</p>
      </noscript>
    </Form>
  );
}
