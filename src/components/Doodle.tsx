import type { ReactNode } from 'react';

// 原創線條圖示：每個物品都有一張小狗臉。用在官方貼圖沒有的標籤上。

const Face = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle cx="-4" cy="0" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="4" cy="0" r="1.3" fill="currentColor" stroke="none" />
    <path d="M-2.4 3q1.2 1.8 2.4 0q1.2 1.8 2.4 0" strokeWidth="1.6" />
  </g>
);

const SHAPES = {
  plane: (
    <>
      <path d="M5 26q0-8 12-8h18q8 0 8 7t-8 7H15Q5 32 5 26z" fill="#fff" />
      <path d="M20 31l-5 10h6l9-10M36 18l5-9h-6l-6 9" fill="#8fd3f4" />
      <Face x={14} y={24} />
    </>
  ),
  house: (
    <>
      <path d="M10 22v19h28V22" fill="#fff" />
      <path d="M5 24L24 7l19 17z" fill="#ff9a9a" />
      <Face x={24} y={30} />
    </>
  ),
  bag: (
    <>
      <path d="M17 18v-4q0-7 7-7t7 7v4" />
      <path d="M9 17h30l3 24H6z" fill="#ffe066" />
      <Face x={24} y={28} />
    </>
  ),
  bowl: (
    <>
      <path d="M17 15q-3-4 0-8M25 15q-3-4 0-8M33 15q-3-4 0-8" />
      <path d="M5 21h38q0 15-12 19H17Q5 36 5 21z" fill="#ffc078" />
      <Face x={24} y={28} />
    </>
  ),
  bus: (
    <>
      <rect x="6" y="9" width="36" height="28" rx="7" fill="#a5e09a" />
      <path d="M6 17h36" />
      <circle cx="15" cy="38" r="4" fill="#fff" />
      <circle cx="33" cy="38" r="4" fill="#fff" />
      <Face x={24} y={25} />
    </>
  ),
  paw: (
    <>
      <path d="M24 23q8 0 11 9t-6 9q-5-2-10 0-9 0-6-9t11-9z" fill="#d3a6f5" />
      <ellipse cx="10" cy="22" rx="4" ry="5" fill="#fff" />
      <ellipse cx="19" cy="12" rx="4" ry="5.5" fill="#fff" />
      <ellipse cx="30" cy="12" rx="4" ry="5.5" fill="#fff" />
      <ellipse cx="39" cy="22" rx="4" ry="5" fill="#fff" />
    </>
  ),
  map: (
    <>
      <path d="M5 13l12-4 14 4 12-4v26l-12 4-14-4-12 4z" fill="#fff" />
      <path d="M17 9v26M31 13v26" strokeDasharray="3 4" strokeWidth="1.6" />
      <path d="M24 33q-8-9-8-14a8 8 0 0116 0q0 5-8 14z" fill="#ff9a9a" />
      <Face x={24} y={18} />
    </>
  ),
  train: (
    <>
      <rect x="9" y="5" width="30" height="32" rx="9" fill="#ff9a9a" />
      <rect x="14" y="10" width="20" height="10" rx="3" fill="#fff" />
      <path d="M14 43l4-6M34 43l-4-6M16 41h16" />
      <circle cx="16" cy="30" r="2" fill="#fff" />
      <circle cx="32" cy="30" r="2" fill="#fff" />
      <Face x={24} y={15} />
    </>
  ),
  car: (
    <>
      <path d="M5 33v-8l6-2 5-9h16l6 9 5 2v8z" fill="#ffd966" />
      <path d="M18 17h12l3 6H15z" fill="#fff" />
      <circle cx="14" cy="34" r="5" fill="#fff" />
      <circle cx="34" cy="34" r="5" fill="#fff" />
      <Face x={24} y={28} />
    </>
  ),
  bike: (
    <>
      <circle cx="11" cy="32" r="8" fill="#fff" />
      <circle cx="37" cy="32" r="8" fill="#fff" />
      <path d="M11 32l8-14h12l6 14M19 18l6 14h-14M29 12h5M17 14h5" />
      <circle cx="24" cy="10" r="6" fill="#fff" />
      <Face x={24} y={10} />
    </>
  ),
  coin: (
    <>
      <circle cx="24" cy="24" r="17" fill="#ffe066" />
      <circle cx="24" cy="24" r="12.5" strokeWidth="1.6" />
      <Face x={24} y={22} />
    </>
  ),
  umbrella: (
    <>
      <path d="M24 26v11q0 5 5 4" />
      <path d="M5 26Q7 9 24 8q17 1 19 18-5-4-9.500 0-5-4-9.500 0-5-4-9.500 0Q10 22 5 26z" fill="#8fd3f4" />
      <Face x={24} y={16} />
    </>
  ),
  sun: (
    <>
      <path d="M24 3v5M24 40v5M3 24h5M40 24h5M9 9l4 4M35 35l4 4M39 9l-4 4M13 35l-4 4" />
      <circle cx="24" cy="24" r="12" fill="#ffc078" />
      <Face x={24} y={23} />
    </>
  ),
  thermometer: (
    <>
      <path d="M18 24V11q0-6 6-6t6 6v13a10 10 0 11-12 0z" fill="#fff" />
      <path d="M24 13v12" stroke="#ff7a7a" />
      <Face x={24} y={31} />
    </>
  ),
  lipstick: (
    <>
      <path d="M18 22V11l12-5v16" fill="#ff9a9a" />
      <rect x="14" y="22" width="20" height="20" rx="3" fill="#fff" />
      <Face x={24} y={30} />
    </>
  ),
  shirt: (
    <>
      <path d="M17 8q7 6 14 0l12 8-5 9-5-3v19H15V22l-5 3-5-9z" fill="#8fd3f4" />
      <Face x={24} y={25} />
    </>
  ),
  candy: (
    <>
      <path d="M13 20L4 13v22l9-7M35 20l9-7v22l-9-7" fill="#fff" />
      <circle cx="24" cy="24" r="12" fill="#ffc078" />
      <Face x={24} y={23} />
    </>
  ),
  shoe: (
    <>
      <path d="M6 14q6 4 12 0l8 10q14 2 16 8v5H6z" fill="#a5e09a" />
      <path d="M6 33h36" />
      <Face x={15} y={24} />
    </>
  ),
  pill: (
    <>
      <rect x="5" y="14" width="38" height="20" rx="10" fill="#fff" />
      <path d="M24 14h9a10 10 0 010 20h-9z" fill="#ff9a9a" />
      <Face x={15} y={23} />
    </>
  ),
  toy: (
    <>
      <circle cx="12" cy="13" r="6" fill="#ffc078" />
      <circle cx="36" cy="13" r="6" fill="#ffc078" />
      <circle cx="24" cy="26" r="16" fill="#ffc078" />
      <Face x={24} y={25} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type DoodleName = keyof typeof SHAPES;

export function Doodle({ name, size = 32 }: { name: DoodleName; size?: number }) {
  return (
    <svg
      className="doodle"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name]}
    </svg>
  );
}
