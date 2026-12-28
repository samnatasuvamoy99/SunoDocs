"use client";

import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { ArrowUpRight, Check, FileText, Headphones, Sparkles } from "lucide-react";
import type { PointerEvent } from "react";
import styles from "./landing-depth.module.css";

/** A CSS 3D illustration: no canvas, external assets, or continuous JS loop. */
export function LearningScene() {
  const reducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useSpring(x, { stiffness: 100, damping: 24 });
  const rotateY = useSpring(y, { stiffness: 100, damping: 24 });

  function tilt(event: PointerEvent<HTMLDivElement>) {
    if (reducedMotion || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    x.set(((event.clientY - bounds.top) / bounds.height - 0.5) * -9);
    y.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 11);
  }

  function reset() { x.set(0); y.set(0); }

  return (
    <div className={styles.scene} onPointerMove={tilt} onPointerLeave={reset} onPointerCancel={reset}>
      <div aria-hidden="true" className={styles.sceneGlow} />
      <motion.div aria-hidden="true" className={styles.sceneStage} style={{ rotateX, rotateY }}>
        <div className={styles.orbit} />
        <div className={styles.orbitInner} />
        <div className={styles.platform} />
        <div className={styles.paperBack} />
        <div className={styles.paper}>
          <div className={styles.paperHeader}>
            <span className={styles.fileIcon}><FileText size={22} /></span>
            <span>YOUR NEXT BIG IDEA<small>Biology notes.pdf</small></span>
            <ArrowUpRight size={17} />
          </div>
          <div className={styles.paperRule} />
          <p className={styles.paperTitle}>A little more clarity.<br />A lot more possibility.</p>
          <div className={styles.textLines}><i /><i /><i /></div>
          <div className={styles.diagram}>
            <span>Read</span><i /><span>Connect</span><i /><span>Understand</span>
          </div>
          <div className={styles.textLines}><i /><i /></div>
          <span className={styles.pageNumber}>YOUR DOCUMENT · PAGE 12</span>
        </div>

        <div className={styles.answerCard}>
          <div className={styles.answerHeader}><span><Sparkles size={16} /> SunoDocs AI</span><span className={styles.readyDot} /></div>
          <p>Make the complex<br /><strong>click.</strong></p>
          <div className={styles.answerText}>Photosynthesis turns light into energy. Think of a leaf as a tiny solar panel.</div>
          <div className={styles.citation}><Check size={13} /> Grounded in your notes <span>p. 12 <ArrowUpRight size={11} /></span></div>
        </div>

        <div className={styles.audioCard}>
          <span className={styles.audioIcon}><Headphones size={18} /></span>
          <div><strong>Take learning anywhere</strong><small>Listen in your language</small></div>
          <div className={styles.wave}>{[12, 22, 16, 30, 20, 27, 13].map((height, index) => <i key={index} style={{ height, animationDelay: `${index * 130}ms` }} />)}</div>
        </div>
        <div className={styles.languageCard}><span>EN</span><span lang="bn">বাংলা</span><span lang="hi">हिन्दी</span></div>
      </motion.div>
      <p className={styles.sceneCaption}><span /> Your notes. A whole new dimension. <span>Illustrated preview</span></p>
    </div>
  );
}
