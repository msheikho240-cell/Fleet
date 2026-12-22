"use client";

import Link from "next/link";
import { LogoMark } from "@/components/ui/Sidebar";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "JO Courier";

/** Left half of the login / signup screens: the route motif on road-sign navy. */
export default function AuthAside({ title, children, footer }: { title: string; children?: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="hidden lg:flex relative overflow-hidden bg-ink text-white p-12 flex-col justify-between">
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M-20 790 C 140 790, 250 760, 340 720 S 480 640, 520 520 S 560 330, 640 290" fill="none" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="26" strokeLinecap="round" />
        <path d="M-20 790 C 140 790, 250 760, 340 720 S 480 640, 520 520 S 560 330, 640 290" fill="none" stroke="#0b7a5c" strokeWidth="6" strokeLinecap="round" />
        <path d="M-20 790 C 140 790, 250 760, 340 720 S 480 640, 520 520 S 560 330, 640 290" fill="none" stroke="#ffc629" strokeWidth="2" strokeDasharray="2 12" strokeLinecap="round" />
        <circle cx="340" cy="720" r="10" fill="#0b7a5c" stroke="#0e1b2a" strokeWidth="4" />
        <circle cx="520" cy="520" r="10" fill="#0b7a5c" stroke="#0e1b2a" strokeWidth="4" />
        <circle cx="596" cy="300" r="14" fill="#ffc629" stroke="#0e1b2a" strokeWidth="5" />
      </svg>
      <Link href="/" className="relative flex items-center gap-3">
        <LogoMark />
        <span className="text-xl font-extrabold font-wide">{APP}</span>
      </Link>
      <div className="relative max-w-md">
        <h2 className="font-wide font-extrabold text-4xl xl:text-5xl leading-[1.02] tracking-[-0.02em]">{title}</h2>
        {children}
      </div>
      <div className="relative text-sm text-slate-400">{footer}</div>
    </div>
  );
}
