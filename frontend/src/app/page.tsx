import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

const title = "Alexandria: book clubs, shelves and reading journals";
const description =
  "Run a book club on a schedule everyone can see, keep every edition you own on a shelf, and write a journal for each book. Private when you want it to be.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website" },
};

export default function Page() {
  return <Landing />;
}
