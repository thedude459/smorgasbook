import type { Person } from "./accounts/person";
import { AppError } from "./errors";

/**
 * Who may do what. Every page, action and route asks here, on the server.
 *
 * Something a person may not see is reported as not found, because saying "not
 * allowed" would confirm that it exists.
 */

/**
 * Requires someone to be signed in.
 *
 * @throws AppError of the kind `not-signed-in`
 */
export function requireSignedIn(person: Person | null): Person {
  if (!person) {
    throw new AppError("not-signed-in", "Please sign in first.");
  }
  return person;
}

/**
 * Requires the host, who alone manages other people's accounts.
 *
 * @throws AppError of the kind `not-signed-in` or `not-found`
 */
export function requireHost(person: Person | null): Person {
  if (!requireSignedIn(person).isHost) {
    throw new AppError("not-found", "This page does not exist.");
  }
  return person!;
}
