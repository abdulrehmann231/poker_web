import type { Metadata } from "next";
import { Inter } from "next/font/google"; // Using Inter for a clean premium look
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Poker Night | Premium Multiplayer",
  description: "Play Texas Hold'em with your friends.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
      </head>
      <body className={inter.className}>
        {children}
      </body>
    </html>
  );
}
