"use client";

export function RenderedAt() {
  const time = new Date().toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <span className="text-xs text-gray-400" suppressHydrationWarning>
      rendered at {time}
    </span>
  );
}
