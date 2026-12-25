"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export function StoryFrame() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [urdu, setUrdu] = useState(false);
  function sync() {
    const doc = frame.current?.contentDocument;
    setUrdu(doc?.documentElement.lang === "ur-Latn");
  }
  return (
    <main
      className="story-frame"
      lang={urdu ? "ur-Latn" : "en"}
      dir="ltr"
      aria-label={urdu ? "HeatGrid ka taaruf" : "Project showcase"}
    >
      <div>
        <strong>HeatGrid Karachi</strong>
        <Link href="/">{urdu ? "Naqshay par wapas" : "Exit showcase"} ↗</Link>
      </div>
      <iframe
        ref={frame}
        src="/showcase/index.html#overview"
        title={urdu ? "HeatGrid Karachi ki kahani" : "HeatGrid Karachi interactive project showcase"}
        onLoad={() => {
          sync();
          frame.current?.contentDocument?.addEventListener("story-language", sync);
        }}
      />
    </main>
  );
}
