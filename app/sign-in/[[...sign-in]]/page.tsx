import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <Suspense fallback={<div className="h-96 w-80 animate-pulse rounded-xl bg-gray-100" />}>
        <SignIn />
      </Suspense>
    </main>
  );
}
