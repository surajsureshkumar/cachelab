// ANTI-PATTERN, used on purpose by Edge Case 2.
//
// A module-level "current category filter" that the page sets from the URL's
// search params on each request, and that other code reads instead of receiving
// the category as an argument. This variable is shared by every request.
//
// A "use cache" function that reads it gets a cache key without the category
// (only arguments and captured local variables are part of the key), so the
// first category requested is cached and returned for every URL.

let currentCategory = "";

export function setCurrentCategory(category: string) {
  currentCategory = category;
}

export function getCurrentCategory(): string {
  return currentCategory;
}
