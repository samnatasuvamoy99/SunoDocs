import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SunoDocs — AI Document Learning",
    short_name: "SunoDocs",
    description:
      "Read Smarter. Understand Deeper. Learn in Your Language. Upload PDFs, chat with page citations, listen to audio explanations, and take AI mock exams.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f5f7fb",
    theme_color: "#4656c8",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon.png",
        sizes: "128x128",
        type: "image/png",
      },
      {
        src: "/images/sunodocs-mark.png",
        sizes: "256x256",
        type: "image/png",
      },
    ],
  };
}
