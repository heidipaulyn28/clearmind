import { ImageResponse } from "next/og";

// Draws the little ClearMind bunny at any size.
export function renderIcon(size: number) {
  const s = (n: number) => Math.round((n * size) / 512);
  const cream = "#fff9ee";
  const pink = "#f7bfce";
  const brown = "#5c4535";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#b7d1a8",
        }}
      >
        <div style={{ position: "absolute", display: "flex", left: s(172), top: s(70), width: s(66), height: s(180), borderRadius: s(33), background: cream }} />
        <div style={{ position: "absolute", display: "flex", left: s(274), top: s(70), width: s(66), height: s(180), borderRadius: s(33), background: cream }} />
        <div style={{ position: "absolute", display: "flex", left: s(191), top: s(100), width: s(28), height: s(118), borderRadius: s(14), background: pink }} />
        <div style={{ position: "absolute", display: "flex", left: s(293), top: s(100), width: s(28), height: s(118), borderRadius: s(14), background: pink }} />
        <div style={{ position: "absolute", display: "flex", left: s(126), top: s(170), width: s(260), height: s(260), borderRadius: s(130), background: cream }} />
        <div style={{ position: "absolute", display: "flex", left: s(156), top: s(326), width: s(40), height: s(40), borderRadius: s(20), background: pink, opacity: 0.7 }} />
        <div style={{ position: "absolute", display: "flex", left: s(316), top: s(326), width: s(40), height: s(40), borderRadius: s(20), background: pink, opacity: 0.7 }} />
        <div style={{ position: "absolute", display: "flex", left: s(200), top: s(292), width: s(28), height: s(28), borderRadius: s(14), background: brown }} />
        <div style={{ position: "absolute", display: "flex", left: s(284), top: s(292), width: s(28), height: s(28), borderRadius: s(14), background: brown }} />
        <div style={{ position: "absolute", display: "flex", left: s(243), top: s(322), width: s(26), height: s(26), borderRadius: s(13), background: pink }} />
      </div>
    ),
    { width: size, height: size }
  );
}
