// ANTI-PATTERN, used on purpose by Edge Cases 3 and 8.
//
// A module-level "current user" that the page sets on each request and that
// other code reads, instead of receiving the user as an argument. This variable
// is shared by every request on the server.
//
// A "use cache" function that reads it gets a cache key that does NOT include the
// user (only arguments and captured local variables are part of the key), so the
// first visitor's data is cached and then served to everyone.

export type CurrentUser = {
  userId: string;
  displayName: string;
  orgRole: string | null;
};

let currentUser: CurrentUser | null = null;

export function setCurrentUser(user: CurrentUser | null) {
  currentUser = user;
}

export function getCurrentUser(): CurrentUser | null {
  return currentUser;
}
