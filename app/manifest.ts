import type { MetadataRoute } from "next";

// iPhones only allow notifications once the app is on the Home Screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EZFocus",
    short_name: "EZFocus",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f2f6f7",
    theme_color: "#14596b",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
