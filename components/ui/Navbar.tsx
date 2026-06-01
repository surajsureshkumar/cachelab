"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, SignInButton, OrganizationSwitcher, useAuth } from "@clerk/nextjs";

function AuthControls() {
  const { isSignedIn } = useAuth();
  if (isSignedIn) {
    return (
      <>
        <OrganizationSwitcher
          hidePersonal
          appearance={{
            elements: {
              rootBox: "flex items-center",
              organizationSwitcherTrigger: "rounded-md border border-gray-200 px-2 py-1 text-sm text-gray-700 hover:bg-gray-50 transition-colors",
            },
          }}
        />
        <UserButton />
      </>
    );
  }
  return (
    <SignInButton>
      <button className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700 transition-colors">
        Sign in
      </button>
    </SignInButton>
  );
}

const NAV_LINKS = [
  { href: "/products", label: "Products" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/admin", label: "Admin" },
  { href: "/edge-cases", label: "Edge Cases" },
  { href: "/recommendation", label: "Recommendation" },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-base font-semibold text-gray-900">
            <span className="text-indigo-600">CacheLab</span>
          </Link>
          <nav className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  pathname.startsWith(link.href)
                    ? "bg-indigo-50 text-indigo-700 font-medium"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <AuthControls />
        </div>
      </div>
    </header>
  );
}
