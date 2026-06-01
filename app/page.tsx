import Link from "next/link";
import { Navbar } from "@/components/ui/Navbar";

const EXPERIMENTS = [
  {
    href: "/products?strategy=none",
    label: "No Cache",
    badge: "bg-red-100 text-red-700 border-red-200",
    description: "Raw fetching on every render. Always fresh, always slow.",
  },
  {
    href: "/products?strategy=react-cache",
    label: "React cache()",
    badge: "bg-blue-100 text-blue-700 border-blue-200",
    description: "Deduplicates calls within a single request. Resets each request.",
  },
  {
    href: "/products?strategy=use-cache",
    label: "use cache",
    badge: "bg-green-100 text-green-700 border-green-200",
    description: "Persists across requests. Fast repeat views, stale data risk.",
  },
];

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-3">
            <span className="text-indigo-600">CacheLab</span>
          </h1>
          <p className="text-lg text-gray-500 max-w-xl mx-auto">
            A side-by-side experiment comparing three Next.js caching strategies -
            measuring performance, freshness, and failure modes.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-12">
          {EXPERIMENTS.map((exp) => (
            <Link
              key={exp.href}
              href={exp.href}
              className="rounded-xl border border-gray-200 bg-white p-5 hover:shadow-md transition-shadow flex flex-col gap-3"
            >
              <span className={`self-start rounded border px-2 py-0.5 text-xs font-semibold ${exp.badge}`}>
                {exp.label}
              </span>
              <p className="text-sm text-gray-600">{exp.description}</p>
              <span className="text-xs text-indigo-500 font-medium mt-auto">Start experiment →</span>
            </Link>
          ))}
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-6">
          <h2 className="font-semibold text-gray-700 mb-3">What this prototype tests</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-500">
            {[
              "Repeat request performance per strategy",
              "Live price & inventory staleness",
              "Fetch deduplication within a request",
              "User-specific data leak risk",
              "Cache invalidation after mutations",
              "Auth interaction with cached components",
              "Metrics: fetch count, render time, freshness",
              "Server actions vs. cached state",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="text-indigo-400 mt-0.5">·</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </main>
    </>
  );
}