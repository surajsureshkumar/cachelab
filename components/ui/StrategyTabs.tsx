"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Strategy = "none" | "react-cache" | "use-cache";

const TABS: { value: Strategy; label: string; color: string; activeColor: string }[] = [
  { value: "none", label: "No Cache", color: "border-red-200 text-red-700 hover:bg-red-50", activeColor: "bg-red-100 border-red-500 text-red-800 font-semibold" },
  { value: "react-cache", label: "React cache()", color: "border-blue-400 text-blue-700 hover:bg-blue-50", activeColor: "bg-blue-100 border-blue-600 text-blue-800 font-semibold" },
  { value: "use-cache", label: "use cache", color: "border-green-400 text-green-700 hover:bg-green-50", activeColor: "bg-green-100 border-green-600 text-green-800 font-semibold" },
];

export function StrategyTabs({ currentStrategy }: { currentStrategy: string }) {
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-gray-500 mr-1">Strategy:</span>
      {TABS.map((tab) => (
        <Link
          key={tab.value}
          href={`${pathname}?strategy=${tab.value}`}
          className={`px-3 py-1.5 text-sm border rounded-md transition-colors ${
            currentStrategy === tab.value ? tab.activeColor : tab.color
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
