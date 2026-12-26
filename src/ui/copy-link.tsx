"use client";

import { useState } from "react";

/** Shows a link with a button to copy it. */
export function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState("");
  return (
    <div className="copy-link">
      <label className="field">
        <span>Link to pass on</span>
        <input
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <button
        type="button"
        className="quiet"
        onClick={() => {
          void navigator.clipboard.writeText(link).then(
            () => setCopied(link),
            // Some browsers refuse. The link can still be selected by hand.
            () => setCopied(""),
          );
        }}
      >
        {copied === link ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
