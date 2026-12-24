import type { ReactNode } from "react";
import "./page.css";

export const metadata = {
  title: "Probation",
  description: "A triage agent that starts with no powers and earns each one by matching what maintainers did.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
