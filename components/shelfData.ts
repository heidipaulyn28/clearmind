export type ColorKey = "sage" | "pond" | "butter" | "blush" | "lavender" | "cocoa";

export const COLORS: Record<ColorKey, { bg: string; bd: string; name: string }> = {
  sage: { bg: "#eaf3e3", bd: "#b7d1a8", name: "Sage" },
  pond: { bg: "#e3f0fa", bd: "#a9cfe9", name: "Sky" },
  butter: { bg: "#fff3c4", bd: "#f6d365", name: "Butter" },
  blush: { bg: "#fde4ea", bd: "#f4b6c6", name: "Pink" },
  lavender: { bg: "#ece6fa", bd: "#cdbef0", name: "Lavender" },
  cocoa: { bg: "#f5ece0", bd: "#d9c3a5", name: "Cocoa" },
};

export type ShelfBook = {
  id: string;
  label: string;
  category_key: string | null;
  custom_category_id: string | null;
  color: ColorKey;
  cover_path: string | null;
  sort_order: number;
};

export const BOOK_ICON = ["M6 4h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6z", "M6 4v16", "M10 9h5"];

export const DEFAULT_BOOKS: { key: string; label: string; color: ColorKey; icon: string[] }[] = [
  { key: "school_career", label: "School", color: "pond", icon: ["M3 9l9-4 9 4-9 4z", "M7 11v5c3 2 7 2 10 0v-5"] },
  { key: "personal", label: "Personal", color: "blush", icon: ["M12 20C5 15 3 10 6 7c2-2 5-1 6 1 1-2 4-3 6-1 3 3 1 8-6 13z"] },
  { key: "money", label: "Money", color: "butter", icon: ["M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0", "M12 7v10", "M9.5 9.5c0-1.5 5-1.5 5 0s-5 1.5-5 3 5 1.5 5 0"] },
  { key: "hobbies", label: "Hobbies", color: "lavender", icon: ["M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0", "M5 9c5 2 9 0 14-2", "M4.5 14c5 2 10 0 15-2", "M8 5c3 5 3 9 0 14"] },
  { key: "health", label: "Health", color: "sage", icon: ["M5 19c0-9 5-14 14-14 0 9-5 14-14 14z", "M5 19c3-4 6-7 10-9"] },
  { key: "ideas_future", label: "Ideas", color: "butter", icon: ["M9 17h6M10 20h4", "M12 3a6 6 0 0 0-3.5 11c.6.5 1 1.2 1 2h5c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"] },
  { key: "home_errands", label: "Home", color: "cocoa", icon: ["M4 11l8-7 8 7v9H4z", "M10 20v-5h4v5"] },
  { key: "food", label: "Food", color: "blush", icon: ["M5 10h12v4a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z", "M17 11h2a2 2 0 0 1 0 4h-2M9 3v3M13 3v3"] },
  { key: "travel", label: "Travel", color: "pond", icon: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M15.5 8.5l-2 5-5 2 2-5z"] },
  { key: "entertainment_learning", label: "Learning", color: "lavender", icon: ["M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8z"] },
  { key: "random", label: "Thoughts", color: "sage", icon: ["M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4 4 0 0 1 17 18z"] },
];