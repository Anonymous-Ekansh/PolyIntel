import "@fontsource-variable/inter/index.css";
import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PolyIntel · Event intelligence",
  description:
    "Trace market moves and test the effect of historical shocks on a USD portfolio.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
