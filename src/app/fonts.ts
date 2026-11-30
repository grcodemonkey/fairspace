import { Geist, Geist_Mono } from "next/font/google";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The `<html>` class of both root layouts: (admin) and (site)/[lang]. */
export const htmlClassName = `${geistSans.variable} ${geistMono.variable} h-full antialiased`;
