import { LookAgain } from "./look-again";

/** Shown while an AI model reads the photos. */
export function ReadingNow() {
  return (
    <>
      <h1>Reading the card</h1>
      <ol role="list" className="stages">
        <li className="done">Your photos are saved</li>
        <li aria-current="step">Reading what they say</li>
        <li>Then you check it against the card</li>
      </ol>
      <p>
        You can leave this page. The recipe waits for you in the cookbook, and
        nobody else sees it until you save it.
      </p>
      <LookAgain />
    </>
  );
}
