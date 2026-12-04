import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { clerkClient, clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher(["/dashboard(.*)", "/admin(.*)", "/edge-cases(.*)", "/products(.*)", "/recommendation(.*)"]);
const isAuthPage = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)"]);

// Sign everyone out when the server restarts.
//
// Clerk keeps a sign-in in the browser, so by default it survives a server
// restart. Each server run gets its own ID here. A signed-out visit stores the
// current run's ID in a cookie, so a sign-in made during this run carries it.
// A signed-in request without the current ID comes from an earlier run: its
// Clerk session is ended and the user is sent to sign in again.
const SERVER_RUN_ID = randomUUID();
const RUN_COOKIE = "cachelab_run";

// Sessions ended by this server run. Clerk's browser token stays valid for up
// to a minute after a session ends, so requests with it are still treated as
// signed out until the browser picks up the change.
const endedSessions = new Set<string>();

function withRunCookie(res: NextResponse) {
  res.cookies.set(RUN_COOKIE, SERVER_RUN_ID, { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}

async function endSession(sessionId: string) {
  try {
    const client = await clerkClient();
    await client.sessions.revokeSession(sessionId);
  } catch {
    // Already ended (for example by an earlier request): nothing to do.
  }
}

export default clerkMiddleware(async (auth, req: NextRequest) => {
  const { sessionId } = await auth();
  const fromThisRun = req.cookies.get(RUN_COOKIE)?.value === SERVER_RUN_ID;

  if (sessionId && (!fromThisRun || endedSessions.has(sessionId))) {
    // Signed in during an earlier server run: end that session once. Let the
    // sign-in pages load so Clerk can clear it in the browser; send everything
    // else there. The cookie marks the next sign-in as belonging to this run.
    if (!endedSessions.has(sessionId)) {
      endedSessions.add(sessionId);
      await endSession(sessionId);
    }
    if (isAuthPage(req)) {
      return withRunCookie(NextResponse.next());
    }
    return withRunCookie(NextResponse.redirect(new URL("/sign-in", req.url)));
  }

  if (isProtectedRoute(req)) {
    await auth.protect();
  }

  if (!sessionId && !fromThisRun) {
    return withRunCookie(NextResponse.next());
  }
});

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)", "/(api|trpc)(.*)"],
};
