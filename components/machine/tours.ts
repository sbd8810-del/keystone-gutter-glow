import { chapters, homeChapters, machine, type Chapter } from "@/content/machine";

// The two scroll tours over the same drawing (MachineScene):
//   "home"    "Why choose Keystone Gutter Glow" on the home page: gutters, windows and gutter guards,
//             two stops each after the opening view, so no service gets more room than another.
//   "vacuum"  the full tour of the vacuum, on /gutter-cleaning.
// Drawing units: 50 = 1 ft.

/** ay: where spare height goes when the screen is taller than the box. 0.5 splits it evenly; higher
 *  puts more of it above, so views at ground level show sky rather than a band of lawn. */
export type Box = { cx: number; cy: number; w: number; h: number; ay?: number };

export type Label = {
  x: number;
  y: number;
  text: string;
  side: "left" | "right";
  dy?: number;
};


/** What's visible at a stop, 0 to 1. The tour fades between one stop's values and the next. */
export interface Show {
  /** The vacuum, its pole and hose, and the person holding it */
  vac: number;
  /** Leaves and sludge in the gutter's cut end */
  debris: number;
  /** The leaf the tour follows */
  leaf: number;
  /** Cutaways of the motor head and the tank */
  head: number;
  tank: number;
  /** The ground-floor window being squeegeed, and the upstairs one done on a pole */
  low: number;
  high: number;
  /** A gutter guard over the cut end */
  guard: number;
}

export interface Tour {
  chapters: Chapter[];
  camera: Box[];
  /** Where the leaf is at each stop: [segment, fraction along it] (see leafSegments) */
  leafAt: [number, number][];
  labels: Label[][];
  show: Show[];
  /** The counter's words at the opening view */
  start: string;
}

const base: Show = { vac: 1, debris: 1, leaf: 1, head: 0, tank: 0, low: 0, high: 0, guard: 0 };

const vacuumCamera: Box[] = [
  { cx: 370, cy: 860, w: 860, h: 1280 }, // the whole setup
  { cx: 361, cy: 289, w: 112, h: 96 }, // nozzle in the gutter
  { cx: 395, cy: 1215, w: 270, h: 560 }, // the bottom of the pole, clamps, Kevlar
  { cx: 575, cy: 1338, w: 410, h: 316, ay: 0.85 }, // pole foot, hose, cart
  { cx: 700, cy: 1336, w: 150, h: 92 }, // the motor head
  { cx: 703, cy: 1392, w: 140, h: 196, ay: 0.7 }, // the tank, cut away
  { cx: 708, cy: 1400, w: 200, h: 210, ay: 0.8 }, // the cart
];

const vacuumLeafAt: [number, number][] = [
  [0, 0],
  [0, 1],
  [2, 0.73],
  [3, 0.5],
  [3, 1],
  [4, 0.62],
  [4, 1],
];

const vacuumLabels: Label[][] = [
  [
    {
      x: 392,
      y: 720,
      text: `Carbon pole, up to ${machine.poleFeet} ft`,
      side: "right",
    },
    { x: 349, y: 300, text: "Nozzle in the gutter", side: "right" },
    {
      x: 520,
      y: 1477,
      text: `${machine.hoseFeet} ft hose`,
      side: "right",
      dy: -16,
    },
    { x: 700, y: 1335, text: "The vacuum", side: "right" },
  ],
  [
    {
      x: 383,
      y: 263,
      text: `${machine.bendDegrees}° silicone bend`,
      side: "right",
    },
    { x: 355, y: 288, text: "Aluminum nozzle", side: "right" },
    { x: 340, y: 311, text: "Wet, packed layer", side: "left" },
  ],
  [
    { x: 392, y: 1062, text: "Quick-release clamp", side: "left" },
    {
      x: 392,
      y: 1160,
      text: `${machine.sectionFeet} ft carbon section`,
      side: "left",
    },
    { x: 392, y: 1380, text: "Kevlar handle section", side: "left" },
  ],
  [
    { x: 392, y: 1468, text: "Pole meets hose", side: "left", dy: -18 },
    {
      x: 560,
      y: 1476,
      text: `${machine.hoseInches} in hose`,
      side: "right",
      dy: -16,
    },
  ],
  [
    {
      x: 681,
      y: 1328,
      text: `Three ${machine.wattsPerMotor.toLocaleString("en-US")} W motors`,
      side: "left",
    },
    { x: 718, y: 1307, text: "A switch per motor", side: "right" },
    { x: 736, y: 1336, text: "Air out", side: "right", dy: 8 },
  ],
  [
    { x: 648, y: 1372, text: "Side inlet", side: "left" },
    { x: 717, y: 1374, text: "Cloth filter", side: "right" },
    { x: 704, y: 1404, text: "Float shut-off", side: "right" },
    { x: 688, y: 1438, text: "Out of your gutter", side: "left" },
  ],
  [
    { x: 736, y: 1459, text: "All-terrain wheel", side: "right" },
    { x: 671, y: 1473, text: "Locking caster", side: "left" },
    { x: 739, y: 1404, text: "Drain hose", side: "right" },
  ],
];


const vacuum: Tour = {
  chapters,
  camera: vacuumCamera,
  leafAt: vacuumLeafAt,
  labels: vacuumLabels,
  show: [base, base, base, base, { ...base, head: 1 }, { ...base, tank: 1 }, { ...base, leaf: 0 }],
  start: "The setup",
};

const windows: Show = { ...base, vac: 0, leaf: 0 };

const home: Tour = {
  chapters: homeChapters,
  camera: [
    { cx: 340, cy: 860, w: 900, h: 1280 }, // the whole house
    { cx: 361, cy: 289, w: 112, h: 96 }, // nozzle in the gutter
    { cx: 690, cy: 1385, w: 230, h: 210, ay: 0.7 }, // the tank, cut away
    { cx: 130, cy: 1200, w: 250, h: 270 }, // the ground-floor window
    { cx: 150, cy: 1020, w: 330, h: 960, ay: 0.8 }, // the upstairs window, on a pole
    { cx: 385, cy: 300, w: 190, h: 150 }, // the gutter being vacuumed, for free
    { cx: 350, cy: 292, w: 92, h: 78 }, // the guard over the clean gutter
  ],
  leafAt: [[0, 0], [0, 1], [4, 0.62], [4, 1], [4, 1], [4, 1], [4, 1]],
  labels: [
    [
      { x: 392, y: 470, text: "Gutters, by vacuum", side: "right" },
      { x: 130, y: 670, text: "Windows, by hand", side: "right" },
      { x: 353, y: 294, text: "Guards go on here", side: "right" },
    ],
    [
      { x: 355, y: 288, text: "Vacuum nozzle", side: "right" },
      { x: 340, y: 311, text: "Wet, packed layer", side: "left" },
    ],
    [
      { x: 648, y: 1372, text: "In from the hose", side: "left" },
      { x: 717, y: 1374, text: "Cloth filter", side: "right" },
      { x: 688, y: 1438, text: "Out of your gutter", side: "left" },
    ],
    [
      { x: 86, y: 1130, text: "Clean glass", side: "right" },
      { x: 160, y: 1212, text: "Squeegee", side: "right" },
      { x: 90, y: 1280, text: "Suds from the mop", side: "right" },
    ],
    [
      { x: 160, y: 668, text: "The same squeegee", side: "right" },
      { x: 130, y: 960, text: "Extension pole", side: "right" },
    ],
    [
      { x: 392, y: 330, text: "Your free cleaning", side: "right" },
      { x: 340, y: 309, text: "Out it comes", side: "left" },
    ],
    [
      { x: 357, y: 285, text: "The guard", side: "right" },
      { x: 346, y: 279, text: "Leaves stay out", side: "left", dy: -10 },
      { x: 343, y: 306, text: "Rain runs in", side: "left" },
    ],
  ],
  show: [
    base,
    base,
    { ...base, tank: 1 },
    { ...windows, low: 1 },
    { ...windows, high: 1 },
    { ...base, leaf: 0 },
    { ...windows, debris: 0, guard: 1 },
  ],
  start: "Three services",
};

export const tours = { home, vacuum };
export type TourId = keyof typeof tours;
