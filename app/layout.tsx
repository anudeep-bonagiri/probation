import "@fontsource-variable/familjen-grotesk/index.css";
import "@fontsource/nanum-pen-script/400.css";
import "./app.css";
import type { ReactNode } from "react";

export const metadata = {
  metadataBase: new URL("https://anudeepb.tech"),
  title: "Still For Sale",
  description: "An agent that checks a shop's listings against 10,142 US product recalls, back to 1973, and says what to pull, with the reason.",
};
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#d9deda" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
