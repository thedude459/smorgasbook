/** The sign of Smorgasbook: an open book on an enamel plate. */
export function Logo() {
  // Next to the name, so there is nothing to read out.
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <circle className="rim" cx="20" cy="20" r="20" />
      <circle className="page" cx="20" cy="20" r="16" />
      <path
        className="rim"
        d="M20 14c-3-2-6-2.3-9-2v13c3-.3 6 0 9 2 3-2 6-2.3 9-2V12c-3-.3-6 0-9 2z"
      />
      <path className="page" d="M19.25 13.500h1.500v13.500h-1.500z" />
    </svg>
  );
}
