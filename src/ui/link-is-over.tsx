/** For an invitation or reset link that opens nothing, or not any more. */
export function LinkIsOver({ title }: { title: string }) {
  return (
    <>
      <h1>{title}</h1>
      <p>
        It was used already, has expired, or part of it is missing. Try copying
        the whole link, or ask the person who sent it for a new one.
      </p>
    </>
  );
}
