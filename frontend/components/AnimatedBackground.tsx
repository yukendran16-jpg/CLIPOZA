import React from "react";

interface AnimatedBackgroundProps {
  variant?: "app" | "auth";
}

interface ParticleSpec {
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  opacity: number;
  color: string;
  glow: string;
  altDrift?: boolean;
}

interface SparkleSpec {
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  color: string;
}

const APP_PARTICLES: ParticleSpec[] = [
  { left: "14%", top: "24%", size: 3, delay: "0s", duration: "15s", opacity: 0.55, color: "#FF1538", glow: "rgba(255, 21, 56, 0.75)" },
  { left: "26%", top: "74%", size: 2, delay: "-3s", duration: "18s", opacity: 0.45, color: "#C084FC", glow: "rgba(192, 132, 252, 0.7)", altDrift: true },
  { left: "34%", top: "42%", size: 3, delay: "-6s", duration: "16s", opacity: 0.5, color: "#EC4899", glow: "rgba(236, 72, 153, 0.75)" },
  { left: "44%", top: "82%", size: 2, delay: "-9s", duration: "19s", opacity: 0.45, color: "#22D3EE", glow: "rgba(34, 211, 238, 0.7)", altDrift: true },
  { left: "53%", top: "28%", size: 3, delay: "-2s", duration: "17s", opacity: 0.55, color: "#FF1538", glow: "rgba(255, 21, 56, 0.75)" },
  { left: "61%", top: "66%", size: 2, delay: "-7s", duration: "20s", opacity: 0.45, color: "#C084FC", glow: "rgba(192, 132, 252, 0.7)", altDrift: true },
  { left: "71%", top: "20%", size: 3, delay: "-11s", duration: "16s", opacity: 0.55, color: "#EC4899", glow: "rgba(236, 72, 153, 0.75)" },
  { left: "79%", top: "56%", size: 2, delay: "-4s", duration: "18s", opacity: 0.45, color: "#22D3EE", glow: "rgba(34, 211, 238, 0.7)", altDrift: true },
  { left: "89%", top: "80%", size: 3, delay: "-8s", duration: "15s", opacity: 0.5, color: "#FF1538", glow: "rgba(255, 21, 56, 0.75)" },
  { left: "48%", top: "14%", size: 2, delay: "-12s", duration: "21s", opacity: 0.4, color: "#22D3EE", glow: "rgba(34, 211, 238, 0.65)", altDrift: true },
  { left: "38%", top: "60%", size: 3, delay: "-5s", duration: "17s", opacity: 0.45, color: "#EC4899", glow: "rgba(236, 72, 153, 0.7)" },
  { left: "66%", top: "40%", size: 2, delay: "-10s", duration: "19s", opacity: 0.45, color: "#C084FC", glow: "rgba(192, 132, 252, 0.7)", altDrift: true },
];

const AUTH_EXTRA_PARTICLES: ParticleSpec[] = [
  { left: "22%", top: "18%", size: 4, delay: "-5s", duration: "14s", opacity: 0.65, color: "#FF1538", glow: "rgba(255, 21, 56, 0.85)" },
  { left: "77%", top: "36%", size: 4, delay: "-10s", duration: "15s", opacity: 0.6, color: "#EC4899", glow: "rgba(236, 72, 153, 0.8)", altDrift: true },
];

const SPARKLES: SparkleSpec[] = [
  { left: "28%", top: "22%", size: 8, delay: "0s", duration: "6.5s", color: "#FF4D6A" },
  { left: "46%", top: "38%", size: 7, delay: "-2.1s", duration: "8s", color: "#22D3EE" },
  { left: "62%", top: "18%", size: 9, delay: "-4.3s", duration: "7.2s", color: "#EC4899" },
  { left: "75%", top: "44%", size: 7, delay: "-1.5s", duration: "8.5s", color: "#C084FC" },
  { left: "36%", top: "72%", size: 8, delay: "-3.4s", duration: "7.8s", color: "#FF1538" },
  { left: "84%", top: "70%", size: 7, delay: "-5.2s", duration: "6.8s", color: "#22D3EE" },
  { left: "56%", top: "78%", size: 8, delay: "-2.8s", duration: "7.5s", color: "#F472B6" },
];

export default function AnimatedBackground({
  variant = "app",
}: AnimatedBackgroundProps) {
  const isAuth = variant === "auth";
  const particles = isAuth
    ? [...APP_PARTICLES, ...AUTH_EXTRA_PARTICLES]
    : APP_PARTICLES;

  return (
    <div
      aria-hidden="true"
      data-testid="clipoza-animated-bg"
      data-variant={variant}
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none bg-[#080808]"
    >
      {/* Slowly moving dark-red & crimson radial gradient waves */}
      <div
        className="clipoza-bg-wave-a absolute -top-[24%] -left-[10%] h-[75vh] w-[75vw] rounded-full blur-3xl"
        style={{
          background: isAuth
            ? "radial-gradient(circle, rgba(255, 21, 56, 0.24) 0%, rgba(169, 0, 32, 0.14) 42%, transparent 72%)"
            : "radial-gradient(circle, rgba(255, 21, 56, 0.14) 0%, rgba(169, 0, 32, 0.08) 45%, transparent 74%)",
        }}
      />

      <div
        className="clipoza-bg-wave-b absolute -bottom-[26%] -right-[10%] h-[80vh] w-[80vw] rounded-full blur-3xl"
        style={{
          background: isAuth
            ? "radial-gradient(circle, rgba(169, 0, 32, 0.26) 0%, rgba(236, 72, 153, 0.12) 45%, transparent 72%)"
            : "radial-gradient(circle, rgba(169, 0, 32, 0.15) 0%, rgba(147, 51, 234, 0.08) 45%, transparent 74%)",
        }}
      />

      {/* Slow-moving glowing light orbs visible across the central content area */}
      <div
        className="clipoza-bg-orb absolute top-[18%] left-[36%] h-[36vh] w-[36vw] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(255, 21, 56, 0.11) 0%, rgba(236, 72, 153, 0.05) 50%, transparent 75%)",
          animationDelay: "-4s",
        }}
      />
      <div
        className="clipoza-bg-orb absolute top-[46%] left-[56%] h-[34vh] w-[34vw] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(147, 51, 234, 0.10) 0%, rgba(34, 211, 238, 0.05) 50%, transparent 75%)",
          animationDelay: "-14s",
        }}
      />
      <div
        className="clipoza-glow-pulse absolute top-[32%] left-[22%] h-[28vh] w-[28vw] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(34, 211, 238, 0.07) 0%, transparent 70%)",
          animationDelay: "-3s",
        }}
      />

      {/* Soft ambient crimson glow */}
      <div
        className="absolute inset-0"
        style={{
          background: isAuth
            ? "radial-gradient(ellipse 68% 55% at 50% 45%, rgba(255, 21, 56, 0.12) 0%, rgba(169, 0, 32, 0.06) 45%, transparent 78%)"
            : "radial-gradient(ellipse 75% 48% at 58% 18%, rgba(255, 21, 56, 0.08) 0%, rgba(169, 0, 32, 0.04) 48%, transparent 78%)",
        }}
      />

      {/* Auth-specific flowing crimson smoke layers */}
      {isAuth && (
        <>
          <div
            className="clipoza-auth-smoke absolute inset-[-12%] blur-3xl"
            style={{
              background:
                "conic-gradient(from 110deg at 50% 50%, transparent 0deg, rgba(169, 0, 32, 0.18) 70deg, transparent 145deg, rgba(255, 21, 56, 0.12) 230deg, transparent 360deg)",
            }}
          />
          <div
            className="clipoza-bg-wave-a absolute top-[18%] left-[22%] h-[55vh] w-[55vw] rounded-full blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(255, 21, 56, 0.11) 0%, transparent 68%)",
            }}
          />
        </>
      )}

      {/* Subtle animated neon light streaks */}
      <div
        className="clipoza-bg-streak absolute top-[18%] -left-[25%] h-px w-[52vw]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255, 21, 56, 0.45) 50%, transparent 100%)",
          boxShadow: "0 0 14px rgba(255, 21, 56, 0.35)",
          animationDuration: "19s",
          animationDelay: "-2s",
        }}
      />
      <div
        className="clipoza-bg-streak absolute top-[54%] -left-[25%] h-px w-[44vw]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(236, 72, 153, 0.36) 50%, transparent 100%)",
          boxShadow: "0 0 12px rgba(192, 132, 252, 0.32)",
          animationDuration: "24s",
          animationDelay: "-10s",
        }}
      />
      <div
        className="clipoza-bg-streak absolute top-[78%] -left-[25%] h-px w-[48vw]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(34, 211, 238, 0.32) 50%, transparent 100%)",
          boxShadow: "0 0 12px rgba(255, 21, 56, 0.25)",
          animationDuration: "21s",
          animationDelay: "-15s",
        }}
      />
      {isAuth && (
        <div
          className="clipoza-bg-streak absolute top-[34%] -left-[25%] h-[1.5px] w-[58vw]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(255, 21, 56, 0.55) 50%, transparent 100%)",
            boxShadow: "0 0 18px rgba(255, 21, 56, 0.45)",
            animationDuration: "16s",
            animationDelay: "-6s",
          }}
        />
      )}

      {/* Subtle star-like sparkles across the central area */}
      {SPARKLES.map((s, idx) => (
        <span
          key={`sp-${idx}`}
          className="clipoza-bg-sparkle absolute block"
          style={{
            left: s.left,
            top: s.top,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animationDelay: s.delay,
            animationDuration: s.duration,
          }}
        >
          <span
            className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 rounded-full"
            style={{
              backgroundColor: s.color,
              boxShadow: `0 0 8px ${s.color}`,
            }}
          />
          <span
            className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 rounded-full"
            style={{
              backgroundColor: s.color,
              boxShadow: `0 0 8px ${s.color}`,
            }}
          />
        </span>
      ))}

      {/* Floating tiny red, purple, pink and cyan particles */}
      {particles.map((p, idx) => (
        <span
          key={`pt-${idx}`}
          className={`${p.altDrift ? "clipoza-bg-particle-alt" : "clipoza-bg-particle"} absolute rounded-full`}
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            opacity: p.opacity,
            backgroundColor: p.color,
            boxShadow: isAuth
              ? `0 0 10px ${p.glow}`
              : `0 0 7px ${p.glow}`,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}

      {/* Subtle dark vignette to keep edges and text high-contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at center, transparent 48%, rgba(8, 8, 8, 0.72) 100%)",
        }}
      />
    </div>
  );
}
