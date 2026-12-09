import { ImageResponse } from "next/og";

export const alt = "AuraFit: Lift with a plan. See it work.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The social sharing card (Open Graph / Twitter). */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: "#fafaf9",
        color: "#1c1917",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <svg width="72" height="72" viewBox="0 0 32 32">
          <rect width="32" height="32" rx="8" fill="#c2410c" />
          <path
            d="M8 22h5v-5h5v-5h6"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span style={{ fontSize: 48, fontWeight: 700 }}>AuraFit</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <span style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2 }}>
          Lift with a plan. See it work.
        </span>
        <span style={{ fontSize: 34, color: "#57534e" }}>
          Log every set. Get clear progressive-overload suggestions.
        </span>
      </div>
      <div
        style={{ display: "flex", height: 12, width: 160, background: "#c2410c", borderRadius: 6 }}
      />
    </div>,
    size,
  );
}
