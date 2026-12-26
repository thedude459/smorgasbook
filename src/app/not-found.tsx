import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>There is nothing here</h1>
      <p>The page may have moved, or the link may be incomplete.</p>
      <p>
        <Link href="/">Go to the start</Link>
      </p>
    </>
  );
}
