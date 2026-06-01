import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <Suspense fallback={<div className="h-96 w-80 animate-pulse rounded-xl bg-gray-100" />}>
        <SignUp />
      </Suspense>
    </main>
  );
}
