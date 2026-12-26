/** One set for the app and the Excel template. All dark enough for white text, also on a black and white printer. */
export const COLORS = [
  { id: "green", name: "Hunter green", hex: "355E3B" },
  { id: "navy", name: "Navy blue", hex: "1F3A5F" },
  { id: "maroon", name: "Maroon", hex: "7A2B34" },
  { id: "brown", name: "Brown", hex: "6B4423" },
  { id: "gray", name: "Dark gray", hex: "3D4349" },
] as const;
export type ColorId = (typeof COLORS)[number]["id"];
