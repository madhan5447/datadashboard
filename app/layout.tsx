import { Inter, Playfair_Display } from "next/font/google";

const body = Inter({ subsets: ["latin"], variable: "--f-body" });
const head = Playfair_Display({ subsets: ["latin"], variable: "--f-head" });

export const metadata = { title: "Agrahara Dashboard" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${body.variable} ${head.variable}`}>{children}</body>
    </html>
  );
}
