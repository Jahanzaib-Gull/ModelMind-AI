"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { ArrowRight, ChevronDown, Menu, Sparkles, X } from "lucide-react";
import { ThemeToggle } from "../theme";
import { LenisProvider, ScrollProgressBar } from "../motion-primitives";

const PRIMARY_LINKS = [
  { href: "/", label: "Home", key: "home" },
  { href: "/features", label: "Features", key: "features" },
  { href: "/how-it-works", label: "How It Works", key: "how-it-works" },
  { href: "/about", label: "About", key: "about" },
  { href: "/docs", label: "Docs", key: "docs" },
  { href: "/faq", label: "FAQ", key: "faq" },
];

const DROPDOWN_ITEMS = [
  { href: "/features", title: "Bento Feature Matrix", desc: "8 live capability instruments & budget controls" },
  { href: "/#inside-the-intelligence", title: "13-Node Agent Graph", desc: "Inspect sensors, reasoning, memory & actuators" },
  { href: "/#ml-playground", title: "Utility Playground", desc: "Live classification & regression trade-off tuning" },
  { href: "/how-it-works", title: "Pipeline Mechanics", desc: "70/15/15 splits & heuristic search strategy" },
];

export function PublicShell({
  activePage,
  children,
}: {
  activePage: string;
  children: ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setDropdownOpen(false);
  }, [activePage]);

  return (
    <MotionConfig reducedMotion="user">
      <LenisProvider>
        <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <ScrollProgressBar />

          <header
            className={`fixed top-0 right-0 left-0 z-40 transition-all duration-300 ${
              scrolled
                ? "border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] py-2.5 backdrop-blur-xl"
                : "bg-transparent py-4"
            }`}
          >
            <div className="mx-auto flex max-w-[1340px] items-center justify-between gap-4 px-5 sm:px-8">
              <Link href="/" className="group inline-flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 font-display text-sm font-bold text-white shadow-[0_6px_20px_-4px_rgba(99,102,241,0.7)] transition-transform group-hover:scale-105">
                  M
                </span>
                <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
                  ModelMind <span className="text-cyan-400">AI</span>
                </span>
              </Link>

              {/* Desktop Nav */}
              <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
                {PRIMARY_LINKS.map((link) => {
                  const isActive = activePage === link.key;
                  return (
                    <Link
                      key={link.key}
                      href={link.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? "text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="public-nav-pill"
                          transition={{ type: "spring", stiffness: 360, damping: 30 }}
                          className="absolute inset-0 -z-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-tint)]"
                        />
                      )}
                      {link.label}
                    </Link>
                  );
                })}

                {/* Interactive Platform Dropdown */}
                <div
                  className="relative"
                  onMouseEnter={() => setDropdownOpen(true)}
                  onMouseLeave={() => setDropdownOpen(false)}
                >
                  <button
                    type="button"
                    aria-expanded={dropdownOpen}
                    onClick={() => setDropdownOpen((o) => !o)}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <span>Explore</span>
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {dropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                        transition={{ duration: 0.16 }}
                        className="glass-panel absolute top-full right-0 mt-2 w-72 rounded-2xl p-2"
                      >
                        {DROPDOWN_ITEMS.map((item) => (
                          <Link
                            key={item.title}
                            href={item.href}
                            onClick={() => setDropdownOpen(false)}
                            className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--bg-elevated)]"
                          >
                            <div className="text-xs font-semibold text-[var(--text-primary)]">{item.title}</div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.desc}</div>
                          </Link>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </nav>

              <div className="flex items-center gap-2.5">
                <ThemeToggle compact />
                <Link
                  href="/studio/login"
                  className="hidden items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_24px_-6px_rgba(99,102,241,0.65)] transition-all hover:brightness-110 sm:inline-flex"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Launch Studio</span>
                </Link>
                <button
                  type="button"
                  aria-label="Toggle mobile menu"
                  aria-expanded={mobileOpen}
                  onClick={() => setMobileOpen((o) => !o)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] lg:hidden"
                >
                  {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Mobile Drawer */}
            <AnimatePresence>
              {mobileOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 lg:hidden"
                >
                  <nav className="grid gap-1.5">
                    {PRIMARY_LINKS.map((link) => (
                      <Link
                        key={link.key}
                        href={link.href}
                        onClick={() => setMobileOpen(false)}
                        className={`rounded-xl px-3 py-2.5 text-sm font-medium ${
                          activePage === link.key
                            ? "bg-[var(--bg-tint)] text-cyan-300"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {link.label}
                      </Link>
                    ))}
                    <Link
                      href="/studio/login"
                      onClick={() => setMobileOpen(false)}
                      className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-3 text-sm font-semibold text-white"
                    >
                      <span>Launch Studio</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </nav>
                </motion.div>
              )}
            </AnimatePresence>
          </header>

          <main>{children}</main>

          <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 py-14">
            <div className="mx-auto grid max-w-[1340px] gap-10 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-display text-base font-bold">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 text-xs text-white">
                    M
                  </span>
                  <span>ModelMind AI</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Autonomous machine learning optimization platform for tabular classification and regression datasets.
                </p>
                <div className="font-mono text-[11px] text-[var(--text-muted)]">
                  Dept. of Computer Science · UET Lahore
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  Product
                </div>
                <ul className="space-y-2 text-[var(--text-muted)]">
                  <li><Link href="/features" className="hover:text-cyan-400">Features Matrix</Link></li>
                  <li><Link href="/how-it-works" className="hover:text-cyan-400">How It Works</Link></li>
                  <li><Link href="/studio/login" className="hover:text-cyan-400">ModelMind Studio</Link></li>
                  <li><Link href="/#ml-playground" className="hover:text-cyan-400">Utility Playground</Link></li>
                </ul>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  Architecture & Docs
                </div>
                <ul className="space-y-2 text-[var(--text-muted)]">
                  <li><Link href="/#inside-the-intelligence" className="hover:text-cyan-400">Inside the Intelligence</Link></li>
                  <li><Link href="/docs" className="hover:text-cyan-400">Documentation</Link></li>
                  <li><Link href="/faq" className="hover:text-cyan-400">FAQ</Link></li>
                  <li><Link href="/about" className="hover:text-cyan-400">About & Team</Link></li>
                </ul>
              </div>

              <div className="space-y-3 text-xs">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  Start Experimenting
                </div>
                <p className="text-[var(--text-muted)]">
                  Upload any labeled CSV or test sample datasets inside the interactive Studio.
                </p>
                <Link
                  href="/studio/login?next=/studio/upload"
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-tint)] px-4 py-2 font-semibold text-[var(--text-primary)] transition-colors hover:bg-indigo-500/20"
                >
                  <span>Upload Dataset</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </footer>
        </div>
      </LenisProvider>
    </MotionConfig>
  );
}

