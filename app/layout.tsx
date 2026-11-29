export const metadata = { title: "Agrahara Dashboard" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#faf7f2", color: "#222" }}>
        {children}
      </body>
    </html>
  );
}
