"use client";

export function HeroSceneFallback() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden opacity-75"
    >
      <div className="absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-indigo-500/20 blur-[120px]" />
      <div className="absolute top-1/3 right-1/4 h-80 w-80 rounded-full bg-cyan-500/15 blur-[110px]" />
      <svg
        viewBox="0 0 1200 700"
        className="h-full w-full object-cover opacity-50"
        fill="none"
      >
        <defs>
          <linearGradient id="mm-flow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#6366f1" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        {[180, 270, 350, 430, 520].map((y, idx) => (
          <path
            key={y}
            d={`M 40 ${y} C 260 ${y + (idx % 2 === 0 ? -40 : 40)}, 420 350, 600 350 C 780 350, 940 ${y + (idx % 2 === 0 ? 35 : -35)}, 1160 ${y}`}
            stroke="url(#mm-flow)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
        ))}
        <circle cx="600" cy="350" r="88" stroke="#6366f1" strokeOpacity="0.35" strokeWidth="1.5" />
        <circle cx="600" cy="350" r="54" stroke="#22d3ee" strokeOpacity="0.5" strokeWidth="1.5" />
        <circle cx="600" cy="350" r="14" fill="#22d3ee" fillOpacity="0.65" />
      </svg>
    </div>
  );
}
