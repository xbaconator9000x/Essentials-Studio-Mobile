/** Line drawings for the tools, all on a 24 by 24 grid. */
const PATHS = {
  pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  eraser: "M9 19l-5-5 9-9 6 6-8 8zM8 10l6 6M9 19h11",
  fill: "M11 4l8 8-7 7-8-8zM4 11h14M20 16c1.500 2 1.500 3.500 0 3.500s-1.500-1.500 0-3.500z",
  shape: "M4 4h10v10H4zM20 15a5 5 0 1 1-10 0 5 5 0 0 1 10 0z",
  shade: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18M12 8l7-1M12 12h9M12 16l7 1",
  select: "M4 7V4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4",
  layers: "M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4",
  star: "M12 3l2.500 6.500L21 12l-6.500 2.500L12 21l-2.500-6.500L3 12l6.500-2.500z",
  edit: "M5 7h9M18 7h1M5 12h2M11 12h8M5 17h7M16 17h3M16 5v4M9 10v4M14 15v4",
  guides: "M4 4h16v16H4zM12 4v16M4 12h16",
  pick: "M4 20l1-4 8-8 3 3-8 8zM11.500 6.500l6 6M14 9l3-4.500a1.800 1.800 0 0 1 2.500 2.500L15 10",
  move: "M8 13V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8a6.500 6.500 0 0 1-6.500 6.500c-2.500 0-4-1-5.500-3.500l-2-3.500a1.400 1.400 0 0 1 2.300-1.500z",
  undo: "M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3",
  redo: "M15 6l5 5-5 5M20 11H10a5 5 0 0 0 0 10h3",
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
