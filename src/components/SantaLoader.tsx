"use client";

/** A small Santa seen from the side, walking (legs, arm and sack swing). Pure SVG + CSS. `speed` below 1 = faster walk. */
export function SantaSprite({ speed = 1, className = "h-11 w-9" }: { speed?: number; className?: string }) {
  return (
    <svg viewBox="0 0 60 72" className={className} style={{ ["--sp" as string]: speed }} aria-hidden>
      <g className="ek-sw">
        <g className="ek-sw-sack">
          <path d="M20 32C8 30 2 38 4 49c1 8 9 11 16 8 5-3 6-12 3-20z" fill="#b9854f" stroke="#8a5f33" strokeWidth="1.4" />
          <path d="M14 31c3-4 8-4 11-1" stroke="#8a5f33" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="9" y="41" width="8" height="8" rx="1" fill="#e63946" /><path d="M13 41v8M9 45h8" stroke="#ffd166" strokeWidth="1.3" />
        </g>
        <g className="ek-sw-b"><rect x="26" y="49" width="9" height="14" rx="4.5" fill="#262633" /><rect x="26" y="60" width="15" height="6" rx="3" fill="#12121b" /></g>
        <rect x="19" y="27" width="26" height="26" rx="11" fill="#d62828" />
        <rect x="19" y="46" width="26" height="6" rx="3" fill="#fff" />
        <rect x="19" y="38" width="26" height="5" fill="#1d1d28" /><rect x="29" y="37" width="7" height="7" rx="1.5" fill="none" stroke="#f4b400" strokeWidth="1.6" />
        <g className="ek-sw-a"><rect x="26" y="49" width="9" height="14" rx="4.5" fill="#34344a" /><rect x="26" y="60" width="15" height="6" rx="3" fill="#1d1d2b" /></g>
        <g className="ek-sw-arm"><rect x="29" y="30" width="8" height="17" rx="4" fill="#e03131" /><circle cx="33" cy="48" r="4.2" fill="#fff" /></g>
        <circle cx="38" cy="19" r="10.5" fill="#ffd9b8" />
        <path d="M36 23c2.500 0 12 0 12 4 0 7-6 9-9 9-4 0-6-4-6-8z" fill="#fff" />
        <circle cx="47.500" cy="21" r="2.600" fill="#f2a58e" />
        <circle cx="43" cy="18.500" r="1.500" fill="#222" />
        <path d="M27 14C26 4 35-1 45 4c-5 1-8 5-8 10z" fill="#d62828" />
        <rect x="27" y="11" width="22" height="5.500" rx="2.700" fill="#fff" />
        <path d="M28 10C24 9 22 12 22 16" stroke="#d62828" strokeWidth="5" strokeLinecap="round" fill="none" />
        <circle cx="21.500" cy="19" r="3.800" fill="#fff" />
      </g>
    </svg>
  );
}


/** Maveli (King Mahabali) for Onam, seen from the side: crown, big moustache, kasavu mundu and his palm-leaf umbrella over the shoulder. Pure SVG + CSS. */
export function MaveliSprite({ speed = 1, className = "h-12 w-9" }: { speed?: number; className?: string }) {
  return (
    <svg viewBox="0 -8 60 80" className={className} style={{ ["--sp" as string]: speed }} aria-hidden>
      <g className="ek-sw">
        <g className="ek-sw-b"><rect x="25" y="50" width="9" height="15" rx="4.500" fill="#a9652f" /><rect x="25" y="62" width="14" height="4.500" rx="2.200" fill="#5a3a1e" /></g>
        <g className="ek-sw-a"><rect x="29" y="50" width="9" height="15" rx="4.500" fill="#c98a4b" /><rect x="29" y="62" width="14" height="4.500" rx="2.200" fill="#6b4626" /></g>
        <ellipse cx="32" cy="36" rx="15" ry="14.500" fill="#c98a4b" />
        <path d="M22 27q10 12 19 0" stroke="#f2b705" strokeWidth="2.200" fill="none" strokeLinecap="round" strokeDasharray="2.500 1.500" />
        <path d="M17 41H47L49 58H15Z" fill="#fff4d6" stroke="#e6d3a0" strokeWidth="1" />
        <rect x="15" y="54.500" width="34" height="3.500" fill="#e0a800" /><path d="M16 51H48" stroke="#e0a800" strokeWidth="1" />
        <path d="M34 29q4 4 3 11" stroke="#c98a4b" strokeWidth="6" fill="none" strokeLinecap="round" />
        <g className="ek-sw-sack">
          <path d="M37 40L21 6" stroke="#6b4a2a" strokeWidth="1.800" strokeLinecap="round" />
          <path d="M6 12Q22-9 38 12Z" fill="#c79a5b" stroke="#8a6a38" strokeWidth="1.200" />
          <path d="M22 1.500V12M14 4.500l4 7.500M30 4.500l-4 7.500" stroke="#8a6a38" strokeWidth="0.900" />
          <circle cx="37" cy="40" r="3.200" fill="#c98a4b" />
        </g>
        <circle cx="38" cy="20" r="9.500" fill="#c98a4b" />
        <path d="M29 18C28 10 38 7 45 12c-5-1-11 0-12 9z" fill="#2a1a10" />
        <circle cx="33.500" cy="20.500" r="2.200" fill="#c98a4b" /><circle cx="33.500" cy="23" r="1.100" fill="#f2b705" />
        <circle cx="47" cy="21" r="2.300" fill="#b97a3d" />
        <circle cx="43" cy="18" r="1.300" fill="#1a1a1a" />
        <path d="M46 24c-4-1.500-7 0-6.500 3.200M46 24c3 0 5 1.500 4.500 3.500" stroke="#1b1b1b" strokeWidth="2.200" fill="none" strokeLinecap="round" />
        <path d="M30 12L31 3 35 8 38-0.500 41 8 45 3 46 12Z" fill="#f2b705" stroke="#c98f00" strokeWidth="0.800" strokeLinejoin="round" />
        <circle cx="38" cy="9" r="1.500" fill="#d62828" />
      </g>
    </svg>
  );
}

/** A lane that a mascot (Santa or Maveli) walks along, turning round at each end. Fill its parent's width; `bubble` is a little speech balloon that travels with him. */
export function SantaWalker({ dur = 20, speed = 1, bubble, width = 40, className = "", kind = "santa" }: { dur?: number; speed?: number; bubble?: string; width?: number; className?: string; kind?: "santa" | "maveli" }) {
  return (
    <div className={`pointer-events-none relative w-full ${className}`} style={{ ["--dur" as string]: `${dur}s`, ["--w" as string]: `${bubble ? 150 : width}px` }} aria-hidden>
      <div className="ek-lane-walker">
        {bubble && (
          <span className="absolute -top-6 left-6 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-red-700 shadow ring-1 ring-red-200">
            {bubble}<span className="absolute -bottom-1 left-2 h-2 w-2 rotate-45 bg-white ring-1 ring-red-200 [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
          </span>
        )}
        <div className="ek-lane-flip" style={{ width }}>{kind === "maveli" ? <MaveliSprite speed={speed} /> : <SantaSprite speed={speed} />}</div>
      </div>
    </div>
  );
}
