import { range } from "d3";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Sky } from "./sky";

export function Mark({ type }: { type: "single" | "three" | "custom" | "sun" }) {
  return (
    <svg aria-hidden="true" width="48" height="48" viewBox="0 0 48 48"
      stroke="currentColor" fill="none" strokeWidth="1.25" strokeLinejoin="round">
      {type === "sun" ? <>
        {range(24).map(i => <path key={i} d={`M24 10V${i%2 ? 6 : 1}`} transform={`rotate(${15*i} 24 24)`}/>)}
        <circle cx="24" cy="24" r="12"/>
        <path d="M27 14A10 10 0 1 0 33 29A10 10 0 0 1 27 14Z" fill="currentColor"/>
      </> : type === "custom" ? <>
        <circle cx="24" cy="24" r="16" strokeDasharray="2 3"/>
        <path d="M24 1L28 19L47 24L28 29L24 47L20 29L1 24L20 19Z M9 9L18 15M39 9L30 15M9 39L18 33M39 39L30 33"/>
      </> : <>
        {type === "three" && <>
          <path d="M11 41L2 13L13 9M37 41L46 13L35 9"/>
          <path d="M13 40L8 9L16 7M35 40L40 9L32 7"/>
        </>}
        <rect x="14" y="6" width="20" height="35" rx="2" />
        <path d="M21 10H27M21 37H27" />
      </>}
      <path d="M24 17Q24 24 29 24Q24 24 24 31Q24 24 19 24Q24 24 24 17" fill="currentColor"/>
    </svg>
  );
}

export function Temple({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState<boolean | null>(null);
  const help = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    function sync() {
      let value = null;
      try { value = localStorage.getItem("motion"); } catch { /* Storage is optional. */ }
      setPaused(value === null ? preference.matches : value === "off");
    }
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  return (
    <div className={`temple ${paused === null ? "" : paused ? "still" : "moving"}`}>
      <Sky paused={paused} />
      <header className="mast">
        <a href="/" className="brand"><Mark type="sun"/>BullTarot</a>
        <button onClick={() => help.current?.showModal()}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20"/>
          </svg>
          How it works
        </button>
        <button className="motion" aria-pressed={!paused} aria-label="Ambient motion"
          title={paused ? "Play animation" : "Pause animation"} onClick={() => {
            try { localStorage.setItem("motion", paused ? "on" : "off"); } catch { /* Session only. */ }
            setPaused(!paused);
          }}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d={paused ? "M5 3L17 10L5 17Z" : "M5 3H8V17H5ZM12 3H15V17H12Z"}/>
          </svg>
        </button>
      </header>
      {children}
      <footer className="base">
        <span>For reflection &amp; entertainment</span>
        <svg width="126" height="24" viewBox="0 0 126 24" fill="currentColor" aria-hidden="true">
          <circle cx="63" cy="12" r="9" />
          {[1,-1].map(side => <g key={side} transform={`translate(63 12) scale(${side} 1)`}>
            <path d="M23 -8A8 8 0 0 1 23 8A12 12 0 0 0 23 -8 M42 -6A6 6 0 0 1 42 6A7 7 0 0 0 42 -6"/>
            <circle cx="60" r="1.5"/>
          </g>)}
        </svg>
        <a href="https://fdrc.sh">Made by Fede ↗</a>
      </footer>
      <dialog ref={help} aria-labelledby="help-title">
        <h2 id="help-title">How it works</h2>
        <p>Think of a question. Draw one card for a quick insight, or explore your past, present and future with three.</p>
        <p>Choose Custom reading to change the spread, focus or deck. Tap a card to turn it over. An upside-down card offers a different perspective.</p>
        <p>Our bull terriers offer playful reflections, not predictions. AI-assisted meanings refresh weekly.</p>
        <button className="tarot-button" onClick={() => help.current?.close()}>Got it</button>
      </dialog>
    </div>
  );
}
