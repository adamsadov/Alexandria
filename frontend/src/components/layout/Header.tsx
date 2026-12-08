// components/layout/Header.tsx
"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { useSession } from "@/lib/session";
import { useRouter } from "next/navigation";

import { motion } from "framer-motion";

// A header prop for including in each function components to either it's an app header or landing page header
interface HeaderProps {
  variant?: "landing" | "app";
}

export function Header({ variant = "app" }: HeaderProps) {
  const { user, logout } = useSession();
  const router = useRouter();

  // variant to specify it's for landing page
  const isLanding = variant === "landing";

  const handleSignOut = async () => {
    await logout();
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-amber-200 bg-amber-50/80 backdrop-blur-sm">
      <div className="container mx-auto max-w-7xl flex h-16 items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-amber-800" />
          <Link
            href="/"
            className="text-xl font-serif font-bold text-amber-900"
          >
            Alexandria
          </Link>
        </div>

        {/* Navigation links */}
        {isLanding ? (
          <nav className="hidden md:flex items-center gap-6">
            <Link
              href="#features"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Features
            </Link>
            <Link
              href="/discovery"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Discover
            </Link>
            <Link
              href="/community"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Community
            </Link>
            <Link
              href="#about"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              About
            </Link>
          </nav>
        ) : (
          <nav className="hidden md:flex items-center gap-6">
            <Link
              href="/discovery"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Discover
            </Link>
            <Link
              href="/journals"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Journals
            </Link>
            <Link
              href="/club"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Book Club
            </Link>
            <Link
              href="/shelves"
              className="text-sm font-medium text-amber-900 hover:text-amber-700"
            >
              Shelves
            </Link>
          </nav>
        )}

        <div className="flex items-center gap-4">
          <ThemeToggle />

          {/* Auth buttons */}
          {user ? (
            <div className="flex items-center gap-4">
              <Link
                href={`/profile/${user.id}`}
                className="flex items-center gap-1.5 text-sm font-medium text-amber-900 hover:text-amber-700"
              >
                My Profile
              </Link>
              <motion.div 
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.9 }}  
                > 
                <Button
                  onClick={handleSignOut}
                  className="bg-amber-800 text-amber-50 hover:bg-amber-900 rounded-full"
                >
                  Sign Out
                </Button>
              </motion.div>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <Link
                href="/auth/sign-in"
                className="text-sm font-medium text-amber-900 hover:text-amber-700"
              >
                Log in
              </Link>
              <Link
                href="/auth/sign-up"
                className={buttonVariants({ variant: "search" })}
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}