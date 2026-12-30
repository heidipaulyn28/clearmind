import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ClearMind",
    short_name: "ClearMind",
    description: "A little less overwhelm, one step at a time.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fff9ee",
    theme_color: "#b7d1a8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Quick write",
        short_name: "Write",
        description: "Get a thought out of your head",
        url: "/write",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Quick to-do",
        short_name: "To-do",
        description: "See and tick off your to-dos",
        url: "/todo",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Notepad",
        short_name: "Notes",
        description: "Open your notes",
        url: "/notes",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Focus Room",
        short_name: "Focus",
        description: "Start a focus timer",
        url: "/focus",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
