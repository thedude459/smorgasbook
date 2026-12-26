"use client";

export default function ErrorPage({
  error,
}: {
  error: Error & { digest?: string };
}) {
  return (
    <>
      <h1>Something went wrong</h1>
      <p>Please try again in a minute.</p>
      {error.digest && (
        <p>If it keeps happening, tell your host this code: {error.digest}</p>
      )}
      <button type="button" onClick={() => window.location.reload()}>
        Try again
      </button>
    </>
  );
}
