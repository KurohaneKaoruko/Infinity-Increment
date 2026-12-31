/** A small set of line icons, kept inline for the offline build. */
const paths = {
  focus: "M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  settings: "M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M8 4h4v4H8ZM14 10h4v4h-4ZM7 16h4v4H7Z",
  sun: "M20 12h2M2 12h2M12 2v2m0 16v2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0",
  moon: "M21 14A9 9 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z",
  terminal: "m4 6 6 6-6 6m9 0h7",
  book: "M12 6C8 3 5 4 2 4v14c4-1 7-1 10 2 3-3 6-3 10-2V4c-3 0-6-1-10 2Zm0 0v14",
  shop: "M4 8h16l1 13H3L4 8Zm4 2V6a4 4 0 0 1 8 0v4",
  puzzle: "M3 5h18M3 12h13M3 19h8m5-3 3 3-3 3m3-3h3",
  ladder: "M2 20h6v-5h5v-5h5V5h4",
  board: "M4 20V9h5v11m0 0V4h6v16m0 0v-7h5v7M2 20h20",
  right: "M4 12h16m-6-6 6 6-6 6",
  chevron: "m9 5 7 7-7 7",
  chip: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  compute: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM9 7h6m-6 5h.1m2.9 0h.1m2.9 0h.1M9 17h.1m2.9 0h.1m2.9 0h.1",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  check: "m4 12 5 5L20 6",
  undo: "M9 5 3 11l6 6M3 11h12a6 6 0 0 1 6 6v2",
  reset: "M4 4v6h6M4 10a8.5 8.5 0 1 1 .5 6",
  hint: "M9 17h6M10 21h4M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9",
  save: "M4 3h13l4 4v14H3V3h1Zm3 0v7h10V3M7 21v-7h10v7",
  clock: "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0ZM12 7v5l3 2",
  bolt: "M13 2 4 14h7l-1 8 10-13h-8l1-7Z",
  close: "M5 5l14 14M5 19 19 5",
} as const;

export type IconName = keyof typeof paths;
export default function Icon(props: { name: IconName; size?: number }) {
  return (
    <svg class="icon" aria-hidden="true" width={props.size ?? 17} height={props.size ?? 17}
      viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
      stroke-linecap="round" stroke-linejoin="round"><path d={paths[props.name]} /></svg>
  );
}
