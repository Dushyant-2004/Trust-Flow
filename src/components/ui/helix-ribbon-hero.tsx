"use client"

import * as React from "react"
import Link from "next/link"
import { toggleHomeTheme, useHomeTheme } from "@/lib/use-home-theme"

/**
 * HelixRibbonHero — a portfolio hero on a flat colour field. The name lands
 * letter by letter beside a small portrait; scrolling pulls the two lines of
 * the name apart while a ribbon of project screenshots, bent around a helix,
 * rises through the screen and spins past. When it has gone, the first six
 * projects drop into a captioned grid.
 *
 * The section pins its stage for "screens" screen heights of scroll. "height"
 * is the stage height and must be a definite length (default 100svh).
 * autoPlay (off by default) runs the scroll story on a loop for an unattended
 * preview; the first wheel, touch, key or scroll hands control back.
 */

export type HelixProject = {
  /** Screenshot, about 3:2. */
  src: string
  /** Caption under the card in the closing grid. */
  title: string
  /** Concept shown when the card is opened. */
  detail?: string
}

export type HelixLink = {
  label: string
  href?: string
  /** When present, the link opens a dropdown of items. */
  items?: { label: string; description: string; href: string }[]
}

export interface HelixRibbonHeroProps {
  /** Stage height. Must be a definite length. */
  height?: string
  /** Screen heights of scroll the story takes. */
  screens?: number
  /** First line of the headline. */
  greeting?: string
  /** Second line, set under the first. */
  name?: string
  portrait?: string
  portraitAlt?: string
  /** Up to twelve ride the ribbon; the first six fill the closing grid. */
  projects?: HelixProject[]
  brand?: string
  links?: HelixLink[]
  signIn?: { label: string; href: string }
  /** When set, Sign In renders as a button (used to open the onboarding modal). */
  onSignIn?: () => void
  cta?: { label: string; href: string }
  /** Small label beside the headline. */
  count?: string
  bio?: string
  scrollHint?: string
  /** Field colour. */
  background?: string
  /** Type colour. */
  foreground?: string
  autoPlay?: boolean
  /** Google Fonts stylesheet, or null to bring your own Anton and Inter Tight. */
  fontHref?: string | null
  className?: string
}

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Anton&family=Inter+Tight:wght@500;600;700&display=swap"
const IMG = "https://kedhar-components.pages.dev/helix-ribbon-hero/"

const DEFAULT_PROJECTS: HelixProject[] = [
  { src: IMG + "client-01.webp", title: "Client 01" },
  { src: IMG + "client-02.webp", title: "Client 02" },
  { src: IMG + "client-03.webp", title: "Client 03" },
  { src: IMG + "client-04.webp", title: "Client 04" },
  { src: IMG + "client-05.webp", title: "Client 05" },
  { src: IMG + "client-06.webp", title: "Client 06" },
  { src: IMG + "client-07.webp", title: "Client 07" },
  { src: IMG + "client-08.webp", title: "Client 08" },
  { src: IMG + "client-09.webp", title: "Index" },
  { src: IMG + "client-10.webp", title: "Journal" },
  { src: IMG + "client-11.webp", title: "Studio" },
  { src: IMG + "client-12.webp", title: "Archive" },
]

const DEFAULT_LINKS = [
  { label: "Home", href: "#" },
  { label: "Services", href: "#" },
  { label: "About", href: "#" },
  { label: "Contact", href: "mailto:kedhareswer.12110626@gmail.com" },
]

// #region motion
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
/** 0 before a, 1 after b, linear between. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a))
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)

/** Scroll windows of the story, 0 to 1 over the pin. */
export const PHASE = {
  bio: [0, 0.06],
  split: [0.08, 0.36],
  helix: [0.02, 0.62],
  grid: [0.53, 0.63],
  gridStagger: 0.026,
  gridScroll: [0.8, 1],
  /** the orbit straightens into an enlarged, readable grid, and holds there
   *  before the pin ends so the square grid is actually seen */
  gridSettle: [0.82, 0.94],
  /** reduced motion: fades in place instead */
  calmOut: [0.04, 0.2],
  calmIn: [0.42, 0.58],
}

/** Cards per helix turn, and the turn's rise in card heights. */
export const HELIX = { perTurn: 7, slices: 4, pitch: 1.34, tiltZ: -17, tiltX: -9 }

/** Headline lines slide apart: line one right, line two left, by this fraction of the width. */
export function headline(p: number) {
  const t = easeInOut(seg(p, PHASE.split[0], PHASE.split[1]))
  return { l1: t, l2: -t, gone: t >= 1 }
}

/** Where the ribbon is: rise 0 = hidden below, 1 = gone above; spin in radians. */
export function helix(p: number) {
  const t = seg(p, PHASE.helix[0], PHASE.helix[1])
  return { rise: easeSine(t) * 0.35 + t * 0.65, spin: -0.85 * Math.PI + t * 2.1 * Math.PI, t }
}

/** Landing progress of grid card i. */
export function gridCard(p: number, i: number) {
  const a = PHASE.grid[0] + i * PHASE.gridStagger
  return easeOut(seg(p, a, a + (PHASE.grid[1] - PHASE.grid[0])))
}

export function gridScroll(p: number) {
  return easeInOut(seg(p, PHASE.gridScroll[0], PHASE.gridScroll[1]))
}

/** Autoplay: play forward, hold on the grid, rewind, rest on the hero, repeat. */
export const AUTO = { play: 10000, hold: 2400, rewind: 3400, rest: 1600 }
export function autoProgress(ms: number) {
  const cycle = AUTO.play + AUTO.hold + AUTO.rewind + AUTO.rest
  const m = ((ms % cycle) + cycle) % cycle
  if (m < AUTO.play) return easeSine(m / AUTO.play)
  if (m < AUTO.play + AUTO.hold) return 1
  if (m < AUTO.play + AUTO.hold + AUTO.rewind) return 1 - easeSine((m - AUTO.play - AUTO.hold) / AUTO.rewind)
  return 0
}
// #endregion

const CSS = [
  ".hrh-root{position:relative;width:100%;isolation:isolate}",
  ".hrh-root img{max-width:none;display:block}",
  ".hrh-stage{position:sticky;top:0;overflow:hidden;color:var(--hrh-fg);background:var(--hrh-bg);--hrh-g:clamp(16px,2.2vw,32px);font-family:'Inter Tight',ui-sans-serif,system-ui,sans-serif}",
  ".hrh-stage::before{content:'';position:absolute;inset:0;z-index:0;pointer-events:none;background:radial-gradient(62% 52% at 14% 6%,rgba(45,212,191,.20),transparent 62%),radial-gradient(56% 50% at 88% 94%,rgba(251,191,36,.13),transparent 66%),radial-gradient(44% 40% at 84% 12%,rgba(167,243,208,.09),transparent 60%)}",
  ".hrh-view{position:absolute;inset:0;perspective-origin:50% 50%}",
  ".hrh-scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}",
  ".hrh-screw,.hrh-group{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}",
  ".hrh-slice{position:absolute;left:0;top:0;transform-origin:0 0;background-repeat:no-repeat;backface-visibility:hidden}",
  ".hrh-line{position:absolute;left:0;top:0;white-space:nowrap;font-family:Anton,Impact,'Arial Narrow',sans-serif;font-weight:400;line-height:1;letter-spacing:-0.005em;text-transform:uppercase}",
  ".hrh-ch{display:inline-block}",
  ".hrh-port{position:absolute;left:0;top:0;overflow:hidden;background:#0b2b25}",
  ".hrh-root:not([data-ready=true]) .hrh-view,.hrh-root:not([data-ready=true]) .hrh-count,.hrh-root:not([data-ready=true]) .hrh-fade{visibility:hidden}",
  ".hrh-root[data-ready=true] .hrh-ch{animation:hrh-rise .7s cubic-bezier(.2,.75,.2,1) both}",
  ".hrh-root[data-ready=true] .hrh-port{animation:hrh-port .8s cubic-bezier(.2,.75,.2,1) .32s both}",
  ".hrh-port img{width:100%;height:100%;object-fit:cover}",
  ".hrh-root[data-ready=true] .hrh-fade{animation:hrh-fade .7s ease-out .55s both}",
  ".hrh-nav{position:absolute;left:0;right:0;top:0;z-index:6;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:clamp(16px,2.4vw,36px);min-height:76px;padding:0 var(--hrh-g);background:var(--hrh-bg);font-size:20px;font-weight:700;letter-spacing:.01em;line-height:1}",
  ".hrh-brand{justify-self:start;font-size:20px;font-weight:700;letter-spacing:.01em;text-decoration:none;color:inherit;white-space:nowrap}",
  ".hrh-nav a{color:inherit;text-decoration:none}",
  ".hrh-nav a:hover{opacity:.78}",
  ".hrh-links{justify-self:center;display:flex;align-items:center;gap:clamp(22px,2.8vw,48px);white-space:nowrap}",
  ".hrh-actions{justify-self:end;display:flex;align-items:center;gap:clamp(16px,2vw,28px);white-space:nowrap}",
  ".hrh-signin{font-weight:700}",
  ".hrh-theme{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border-radius:10px;border:1px solid var(--home-line,rgba(244,241,232,.22));background:transparent;color:inherit;cursor:pointer;transition:border-color .2s ease,background .2s ease,color .2s ease}",
  ".hrh-theme:hover{border-color:var(--home-accent,#5eead4);color:var(--home-accent,#5eead4);background:var(--home-tint,rgba(94,234,212,.08))}",
  ".hrh-theme:focus-visible{outline:2px solid var(--home-accent,#5eead4);outline-offset:2px}",
  ".hrh-nav .hrh-cta{display:inline-flex;align-items:center;height:46px;padding:0 24px;border-radius:10px;background:var(--home-cta-bg,#f4f1e8);color:var(--home-cta-fg,#06120f);font-size:18px;font-weight:700;transition:transform .2s ease,background .2s ease}",
  ".hrh-nav .hrh-cta:hover{opacity:1;background:#ffffff;transform:translateY(-1px)}",
  ".hrh-menu{position:relative;display:flex;align-items:center}",
  ".hrh-menu-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 0;border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer}",
  ".hrh-menu-btn svg{transition:transform .2s ease}",
  ".hrh-menu:hover .hrh-menu-btn svg,.hrh-menu:focus-within .hrh-menu-btn svg{transform:rotate(180deg)}",
  ".hrh-drop{position:absolute;top:calc(100% + 12px);left:0;width:min(400px,72vw);padding:10px;border-radius:14px;border:1px solid rgba(94,234,212,.18);background:#0c211c;box-shadow:0 28px 60px rgba(0,0,0,.55);opacity:0;visibility:hidden;pointer-events:none;transform:translateY(-6px);transition:opacity .18s ease,transform .18s ease,visibility 0s .18s}",
  ".hrh-menu:hover .hrh-drop,.hrh-menu:focus-within .hrh-drop{opacity:1;visibility:visible;pointer-events:auto;transform:translateY(0);transition:opacity .18s ease,transform .18s ease}",
  ".hrh-drop a{display:block;padding:12px 14px;border-radius:10px}",
  ".hrh-drop a:hover{background:rgba(94,234,212,.09);opacity:1}",
  ".hrh-drop-title{display:block;font-size:15px;font-weight:700;color:#f4f1e8}",
  ".hrh-drop-desc{display:block;margin-top:3px;font-size:13px;line-height:1.45;color:#a9c3b9;white-space:normal}",
  ".hrh-mobile{display:none;position:relative}",
  ".hrh-mobile summary{list-style:none;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:10px;border:1px solid rgba(244,241,232,.22);cursor:pointer}",
  ".hrh-mobile summary::-webkit-details-marker{display:none}",
  ".hrh-mobile summary:hover{border-color:rgba(94,234,212,.6)}",
  ".hrh-mobile[open] summary{border-color:rgba(94,234,212,.6);color:#5eead4}",
  ".hrh-mobile-panel{position:absolute;right:0;top:calc(100% + 10px);z-index:2;display:flex;flex-direction:column;gap:2px;width:min(276px,78vw);padding:10px;border-radius:14px;border:1px solid rgba(94,234,212,.2);background:#0c211c;box-shadow:0 28px 60px rgba(0,0,0,.55)}",
  ".hrh-mobile-panel a{padding:12px 14px;border-radius:10px;font-size:16px;font-weight:600;white-space:normal}",
  ".hrh-mobile-panel a:hover{background:rgba(94,234,212,.1);opacity:1}",
  ".hrh-mobile-group{padding:12px 14px 4px;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#7f9c92}",
  ".hrh-foot{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:var(--hrh-g)}",
  ".hrh-foot-main{display:flex;flex-direction:column;gap:clamp(18px,2.2vw,32px)}",
  ".hrh-facts{display:flex;flex-wrap:wrap;gap:clamp(20px,3vw,54px);margin:0;padding-top:clamp(14px,1.6vw,22px);border-top:1px solid rgba(244,241,232,.16)}",
  ".hrh-facts>div{display:flex;flex-direction:column;gap:7px}",
  ".hrh-facts dt{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;line-height:1;color:#7f9c92}",
  ".hrh-facts dd{margin:0;font-family:Anton,Impact,'Arial Narrow',sans-serif;font-size:clamp(26px,3.1vw,44px);font-weight:400;line-height:.95;letter-spacing:-.01em;text-transform:uppercase;color:#5eead4}",
  ".hrh-bio{margin:0;max-width:24em;font-size:clamp(14px,1.3vw,19px);font-weight:600;line-height:1.22;letter-spacing:-0.01em}",
  ".hrh-hint{font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;line-height:1;white-space:nowrap}",
  ".hrh-count{position:absolute;left:0;top:0;z-index:3;font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;line-height:1;white-space:nowrap}",
  ".hrh-grid{position:absolute;inset:0;z-index:5;pointer-events:none}",
  ".hrh-card{position:absolute;left:0;top:0;opacity:0;pointer-events:none;cursor:pointer;-webkit-tap-highlight-color:transparent}",
  ".hrh-card-img{position:relative;overflow:hidden;box-sizing:border-box;background:#0c211c;border:1px solid rgba(94,234,212,.16);border-radius:16px;outline:2px solid transparent;transition:transform .28s cubic-bezier(.2,.75,.2,1),box-shadow .28s,outline-color .2s}",
  ".hrh-card:hover .hrh-card-img,.hrh-card:focus-visible .hrh-card-img{transform:scale(1.04);box-shadow:0 0 0 2px #2dd4bf,0 20px 44px rgba(0,0,0,.5)}",
  ".hrh-card:focus-visible{outline:none}",
  ".hrh-card-img img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}",
  ".hrh-cap{display:flex;justify-content:space-between;padding-top:10px;font-size:12px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;line-height:1}",
  ".hrh-detail{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:clamp(16px,4vw,48px);background:rgba(3,10,8,.76);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:hrh-fade .25s ease both}",
  ".hrh-detail-panel{position:relative;width:min(560px,100%);max-height:100%;overflow:auto;padding:clamp(20px,3vw,32px);border-radius:20px;border:1px solid rgba(94,234,212,.32);background:#0c211c;box-shadow:0 30px 80px rgba(0,0,0,.55);color:#f4f1e8}",
  ".hrh-detail-panel img{width:100%;height:auto;border-radius:12px;border:1px solid rgba(255,255,255,.08);margin-bottom:18px}",
  ".hrh-detail-index{margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.18em;color:#5eead4}",
  ".hrh-detail-panel h2{margin:0;font-family:Anton,Impact,'Arial Narrow',sans-serif;font-size:34px;font-weight:400;line-height:1;letter-spacing:.02em;text-transform:uppercase}",
  ".hrh-detail-panel p{margin:12px 0 0;font-size:15px;line-height:1.6;color:#a9c3b9}",
  ".hrh-detail-close{position:absolute;top:14px;right:14px;width:36px;height:36px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:inherit;font-size:20px;line-height:1;cursor:pointer}",
  ".hrh-detail-close:hover{background:rgba(255,255,255,.16)}",
  "[data-home-theme=light] .hrh-stage::before{background:radial-gradient(circle,rgba(26,31,28,.11) 1px,transparent 1.4px) 0 0/26px 26px,radial-gradient(62% 52% at 14% 6%,rgba(13,148,136,.30),transparent 62%),radial-gradient(56% 50% at 88% 94%,rgba(217,119,6,.22),transparent 66%),radial-gradient(44% 40% at 84% 12%,rgba(20,184,166,.18),transparent 60%),radial-gradient(120% 80% at 50% 120%,rgba(26,31,28,.10),transparent 70%),linear-gradient(180deg,#f1eee5 0%,#ece7da 46%,#e3dccb 100%)}",
  "[data-home-theme=light] .hrh-port{background:#e2dccd}",
  "[data-home-theme=light] .hrh-nav .hrh-cta:hover{background:#2a322d}",
  "[data-home-theme=light] .hrh-drop{background:#faf7f0;border-color:rgba(26,31,28,.14);box-shadow:0 24px 48px rgba(26,31,28,.16)}",
  "[data-home-theme=light] .hrh-drop a:hover{background:rgba(14,107,97,.09)}",
  "[data-home-theme=light] .hrh-drop-title{color:#1a1f1c}",
  "[data-home-theme=light] .hrh-drop-desc{color:#5d6660}",
  "[data-home-theme=light] .hrh-mobile summary{border-color:rgba(26,31,28,.24)}",
  "[data-home-theme=light] .hrh-mobile summary:hover,[data-home-theme=light] .hrh-mobile[open] summary{border-color:#0e6b61;color:#0e6b61}",
  "[data-home-theme=light] .hrh-mobile-panel{background:#faf7f0;border-color:rgba(26,31,28,.14);box-shadow:0 24px 48px rgba(26,31,28,.16)}",
  "[data-home-theme=light] .hrh-mobile-panel a:hover{background:rgba(14,107,97,.09)}",
  "[data-home-theme=light] .hrh-mobile-group{color:#5d6660}",
  "[data-home-theme=light] .hrh-facts{border-top-color:rgba(26,31,28,.16)}",
  "[data-home-theme=light] .hrh-facts dt{color:#5d6660}",
  "[data-home-theme=light] .hrh-facts dd{color:#0e6b61}",
  "[data-home-theme=light] .hrh-card-img{background:#faf7f0;border-color:rgba(26,31,28,.14)}",
  "[data-home-theme=light] .hrh-card:hover .hrh-card-img,[data-home-theme=light] .hrh-card:focus-visible .hrh-card-img{box-shadow:0 0 0 2px #0e6b61,0 18px 36px rgba(26,31,28,.2)}",
  "[data-home-theme=light] .hrh-detail{background:rgba(241,238,229,.86)}",
  "[data-home-theme=light] .hrh-detail-panel{background:#faf7f0;border-color:rgba(26,31,28,.14);box-shadow:0 30px 60px rgba(26,31,28,.2);color:#1a1f1c}",
  "[data-home-theme=light] .hrh-detail-panel img{border-color:rgba(26,31,28,.12)}",
  "[data-home-theme=light] .hrh-detail-index{color:#0e6b61}",
  "[data-home-theme=light] .hrh-detail-panel p{color:#5d6660}",
  "[data-home-theme=light] .hrh-detail-close{border-color:rgba(26,31,28,.2);background:rgba(26,31,28,.05)}",
  "[data-home-theme=light] .hrh-detail-close:hover{background:rgba(26,31,28,.12)}",
  ".hrh-orbit-title{position:absolute;left:50%;top:50%;z-index:120;width:min(780px,84vw);text-align:center;pointer-events:none;opacity:0;transform:translate(-50%,-50%)}",
  ".hrh-orbit-title p{margin:0}",
  ".hrh-orbit-eyebrow{font-size:clamp(14px,1.35vw,21px);font-weight:800;letter-spacing:.3em;color:var(--home-accent,#5eead4)}",
  ".hrh-orbit-title h2{margin:14px 0 0;font-family:Anton,Impact,'Arial Narrow',sans-serif;font-weight:400;font-size:clamp(40px,6.1vw,94px);line-height:.94;letter-spacing:.005em;text-transform:uppercase}",
  ".hrh-orbit-sub{margin-top:20px;font-size:clamp(14px,1.25vw,19px);font-weight:700;letter-spacing:.09em;text-transform:uppercase;opacity:.72}",
  "@media (max-width:719px){.hrh-orbit-title{top:15%;width:92vw}.hrh-orbit-title h2{font-size:clamp(34px,8.6vw,56px)}.hrh-orbit-sub{margin-top:14px;font-size:12px}}",
  "@keyframes hrh-rise{from{transform:translateY(60%);filter:blur(12px);opacity:0}60%{opacity:1}to{transform:none;filter:blur(0);opacity:1}}",
  "@keyframes hrh-port{from{clip-path:inset(0 0 100% 0);filter:blur(8px)}to{clip-path:inset(0 0 0 0);filter:blur(0)}}",
  "@keyframes hrh-fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
  "@media (max-width:1180px){.hrh-nav{font-size:16px}.hrh-brand{font-size:16px}.hrh-links{gap:18px}.hrh-nav .hrh-cta{font-size:16px}}",
  "@media (max-width:719px){.hrh-links{display:none}.hrh-signin{display:none}.hrh-mobile{display:block}}",
  "@media (prefers-reduced-motion:reduce){.hrh-root[data-ready=true] .hrh-ch,.hrh-root[data-ready=true] .hrh-port,.hrh-root[data-ready=true] .hrh-fade{animation:none}}",
].join("\n")

const px = (v: number) => v.toFixed(2) + "px"

function prefersReduced() {
  return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export default function HelixRibbonHero({
  height = "100svh",
  screens = 5,
  greeting = "Hey, I'm",
  name = "Kedhar’",
  portrait = IMG + "portrait.webp",
  portraitAlt = "Portrait of Kedhareswer",
  projects = DEFAULT_PROJECTS,
  brand = "Kedhareswer",
  links = DEFAULT_LINKS,
  signIn,
  onSignIn,
  cta = { label: "Book a call", href: "mailto:kedhareswer.12110626@gmail.com" },
  count = "( 12 projects )",
  bio = "Kedhareswer is a designer and front-end developer making interfaces, identities and motion for Client 1, Client 2 and Client 3.",
  scrollHint = "Scroll down",
  background = "#f2140c",
  foreground = "#f7f3ee",
  autoPlay = false,
  fontHref = FONT_HREF,
  className,
}: HelixRibbonHeroProps) {
  const rootRef = React.useRef(null as HTMLElement | null)
  const stageRef = React.useRef(null as HTMLDivElement | null)
  const viewRef = React.useRef(null as HTMLDivElement | null)
  const groupRef = React.useRef(null as HTMLDivElement | null)
  const screwRef = React.useRef(null as HTMLDivElement | null)
  const l1Ref = React.useRef(null as HTMLDivElement | null)
  const l2Ref = React.useRef(null as HTMLDivElement | null)
  const portRef = React.useRef(null as HTMLDivElement | null)
  const countRef = React.useRef(null as HTMLDivElement | null)
  const orbitRef = React.useRef(null as HTMLDivElement | null)
  const footRef = React.useRef(null as HTMLDivElement | null)
  const gridRef = React.useRef(null as HTMLDivElement | null)
  // The ribbon's lower end leaves the screen last, while the grid lands, so
  // the grid's six sit at its upper end and are gone before their tiles arrive.
  const theme = useHomeTheme()
  // Each illustration ships a light twin (<name>-light.svg) for the light theme.
  const withTheme = (src: string) =>
    theme === "light" && src.endsWith(".svg") ? src.replace(/\.svg$/, "-light.svg") : src
  const themed = projects.map((project) => ({ ...project, src: withTheme(project.src) }))
  const ribbon = themed.slice(0, 12).reverse()
  const tiles = themed.slice(0, 6)
  const [ready, setReady] = React.useState(false)
  const [reduced] = React.useState(prefersReduced)
  const [selected, setSelected] = React.useState<number | null>(null)

  // Lay out once the faces are in (or after 2.5 s without them), so the
  // headline is measured once and its intro plays once.
  React.useEffect(() => {
    let live = true
    const go = () => live && setReady(true)
    const fonts = typeof document !== "undefined" ? document.fonts : undefined
    const t = window.setTimeout(go, 2500)
    if (fonts) {
      Promise.all([fonts.load("400 100px Anton"), fonts.load("700 13px 'Inter Tight'")])
        .catch(() => undefined)
        .then(go)
    } else go()
    return () => {
      live = false
      window.clearTimeout(t)
    }
  }, [])

  React.useEffect(() => {
    if (selected === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [selected])

  React.useEffect(() => {
    const root = rootRef.current
    const stage = stageRef.current
    const view = viewRef.current
    const group = groupRef.current
    const screw = screwRef.current
    const l1 = l1Ref.current
    const l2 = l2Ref.current
    const port = portRef.current
    const countEl = countRef.current
    const foot = footRef.current
  const orbitTitle = orbitRef.current
    const grid = gridRef.current
    if (!ready || !root || !stage || !view || !group || !screw || !l1 || !l2 || !port || !countEl || !foot || !grid) return
    const slices = Array.from(screw.children) as HTMLDivElement[]
    // the centre copy also lives in the grid, so pick the cards by class
    const cards = Array.from(grid.querySelectorAll<HTMLDivElement>(".hrh-card"))
    const n = ribbon.length
    const S = HELIX.slices

    // ---- layout, redone on resize and when the fonts land ----
    const L = {
      W: 0, H: 0, R: 0, cw: 0, ch: 0, pitch: 0, dTheta: 0, persp: 0, zHead: 0,
      l1x: 0, l2x: 0, cols: 3, slot: [] as { x: number; y: number }[], tw: 0, th: 0, gridH: 0, top: 0, g: 0,
    }
    const layout = () => {
      const W = stage.clientWidth
      const H = stage.clientHeight
      if (!W || !H) return
      L.W = W
      L.H = H
      const mobile = W < 720
      const g = parseFloat(getComputedStyle(foot).paddingLeft) || 24
      L.g = g

      // helix
      const U = Math.max(Math.min(W, H * 1.6), H * 0.62)
      L.cw = U * 0.4
      L.ch = L.cw / 1.5
      L.dTheta = (Math.PI * 2) / HELIX.perTurn
      L.R = L.cw / L.dTheta
      L.pitch = L.ch * HELIX.pitch
      L.persp = U * 1.05
      view.style.perspective = px(L.persp)
      const sw = 2 * L.R * Math.sin(L.dTheta / S / 2)
      const dy = (L.pitch * (L.dTheta / S)) / (Math.PI * 2)
      const skew = (Math.atan2(dy, sw) * 180) / Math.PI
      // two faces per slice, both readable: the back one is turned round and
      // shows the mirror segment, so the ribbon never shows reversed text
      for (let k = 0; k < slices.length; k++) {
        const back = k % 2
        const i = Math.floor(k / (2 * S))
        const j = Math.floor(k / 2) % S
        const a = i * L.dTheta + (j + 0.5) * (L.dTheta / S)
        const y = -(L.pitch * a) / (Math.PI * 2)
        const el = slices[k]
        // 1px of overlap each side hides the anti-aliasing hairline at every seam
        el.style.width = px(sw + 2)
        el.style.height = px(L.ch)
        el.style.backgroundSize = px(sw * S) + " " + px(L.ch)
        el.style.backgroundPosition = px(1 - (back ? S - 1 - j : j) * sw) + " 0px"
        el.style.transform =
          "rotateY(" + ((a * 180) / Math.PI).toFixed(3) + "deg) translate3d(" + px(-sw / 2 - 1) + "," + px(y - L.ch / 2 + dy / 2) + "," + px(L.R) + ") skewY(" + (-skew).toFixed(3) + "deg)" + (back ? " translateX(" + px(sw + 2) + ") rotateY(180deg)" : "")
      }

      // headline: measured at 100px, then fitted. It sits a little behind the
      // ribbon's front so the near cards pass in front of it; its layout is
      // enlarged by exactly what the perspective takes away, so it renders 1:1.
      L.zHead = -L.R * 0.45
      const s = L.persp / (L.persp - L.zHead)
      l1.style.fontSize = "100px"
      l2.style.fontSize = "100px"
      const w1 = l1.offsetWidth
      const w2 = l2.offsetWidth
      // Anton's cap height and its baseline in a line-height: 1 box, as
      // fractions of the font size (measured from rendered ink).
      const cap = 0.86
      const base = 0.925
      const lead1 = l1.querySelector("[data-lead]") as HTMLElement | null
      const o2 = lead1 ? lead1.offsetWidth / 100 : 0.5
      const pw = cap * 0.8
      const gap = 0.06
      const lg = cap * 0.1
      const bw = Math.max(w1 / 100 + gap + pw, o2 + w2 / 100)
      const bh = cap * 2 + lg
      const f = Math.min((mobile ? 0.9 : 0.8) * W / bw, (mobile ? 0.36 : 0.47) * H / bh)
      const capH = cap * f
      const left = -(bw * f) / 2 + (mobile ? 0 : W * 0.015)
      const topY = H * (mobile ? -0.08 : -0.06) - (bh * f) / 2
      const place = (el: HTMLElement, x: number, capTop: number) => {
        el.style.fontSize = px(f / s)
        el.dataset.x = String(x / s)
        el.dataset.y = String((capTop - base * f + capH) / s)
      }
      place(l1, left, topY)
      place(l2, left + o2 * f, topY + capH + lg * f)
      L.l1x = left
      L.l2x = left + o2 * f
      port.style.width = px((pw * f) / s)
      port.style.height = px(capH / s)
      port.dataset.x = String((left + (w1 / 100 + gap) * f) / s)
      port.dataset.y = String(topY / s)
      // the count sits on the second line's baseline, left of it (under it on phones)
      const ch = countEl.offsetHeight
      const baseline2 = topY + capH * 2 + lg * f
      if (mobile) {
        countEl.style.left = px(W / 2 + left)
        countEl.style.top = px(H / 2 + baseline2 + 22)
      } else {
        countEl.style.left = px(W / 2 + left)
        countEl.style.top = px(H / 2 + baseline2 - ch)
      }

      // grid
      const cols = mobile ? 2 : 3
      const gx = mobile ? 12 : Math.round(g * 0.9)
      const gy = mobile ? 22 : Math.round(g * 1.2)
      const navH = (stage.querySelector(".hrh-nav") as HTMLElement).offsetHeight
      L.cols = cols
      L.tw = (W - 2 * g - (cols - 1) * gx) / cols
      L.th = L.tw / 1.5
      const capRow = 22
      const rows = Math.ceil(tiles.length / cols)
      L.gridH = rows * (L.th + capRow) + (rows - 1) * gy
      L.top = navH + (mobile ? 12 : g * 0.6)
      L.slot = tiles.map((_, i) => ({ x: g + (i % cols) * (L.tw + gx), y: Math.floor(i / cols) * (L.th + capRow + gy) }))
      cards.forEach((c) => {
        const img = c.firstElementChild as HTMLElement
        img.style.width = px(L.tw)
        img.style.height = px(L.th)
        c.style.width = px(L.tw)
      })
      draw(true)
    }

    // ---- per frame ----
    let cur = 0
    let goal = 0
    const shade = new Float32Array(slices.length).fill(-1)
    const draw = (force?: boolean) => {
      const p = cur
      const { W, H } = L
      if (!W) return
      const calm = reduced

      // headline + chrome
      const hd = headline(p)
      const out = calm ? 1 - seg(p, PHASE.calmOut[0], PHASE.calmOut[1]) : 1
      const shift = W * 0.95
      const z = L.zHead
      const s = L.persp / (L.persp - z)
      const setHead = (el: HTMLElement, dx: number) => {
        const x = Number(el.dataset.x) + dx / s
        const y = Number(el.dataset.y)
        el.style.transform = "translate3d(" + px(x) + "," + px(y) + "," + px(z) + ")"
        el.style.opacity = calm ? String(out) : hd.gone ? "0" : "1"
      }
      setHead(l1, calm ? 0 : hd.l1 * shift)
      setHead(port, calm ? 0 : hd.l1 * shift)
      setHead(l2, calm ? 0 : hd.l2 * shift)
      const bioT = calm ? 1 - out : seg(p, PHASE.bio[0], PHASE.bio[1])
      foot.style.opacity = String(1 - bioT)
      foot.style.transform = "translateY(" + px(bioT * 40) + ")"
      const cT = calm ? 1 - out : seg(p, PHASE.split[0], PHASE.split[0] + 0.08)
      countEl.style.opacity = String(1 - cT)
      countEl.style.transform = "translateX(" + px(-cT * 30) + ")"

      // helix
      const hx = helix(p)
      if (calm || hx.t <= 0 || hx.t >= 1) {
        group.style.visibility = "hidden"
      } else {
        group.style.visibility = "visible"
        const span = (L.pitch * ((n - 1) * L.dTheta)) / (Math.PI * 2)
        const reach = H / 2 + span / 2 + L.ch * 1.6
        const rise = reach - hx.rise * 2 * reach
        const phi = hx.spin
        const screwY = -(L.pitch * phi) / (Math.PI * 2)
        const centre = -(span / 2) + screwY
        group.style.transform =
          "translate3d(" + px(-W * 0.04) + "," + px(rise - centre) + "," + px(-L.R) + ") rotateZ(" + HELIX.tiltZ + "deg) rotateX(" + HELIX.tiltX + "deg)"
        screw.style.transform = "rotateY(" + ((phi * 180) / Math.PI).toFixed(3) + "deg) translateY(" + px(screwY) + ")"
        for (let k = 0; k < slices.length; k++) {
          const i = Math.floor(k / (2 * S))
          const j = Math.floor(k / 2) % S
          const a = i * L.dTheta + (j + 0.5) * (L.dTheta / S) + phi
          const c = k % 2 ? -Math.cos(a) : Math.cos(a)
          if (c < -0.05) continue
          const b = 0.66 + 0.34 * Math.max(0, c)
          if (force || Math.abs(b - shade[k]) > 0.015) {
            shade[k] = b
            slices[k].style.filter = "brightness(" + b.toFixed(3) + ")"
          }
        }
      }

      // grid
      const scrollY = gridScroll(p)
      const avail = H - L.top - L.g
      const landY = H * 0.4
      const endY = L.gridH <= avail ? L.top + (avail - L.gridH) / 2 : H - L.g - L.gridH
      const baseY = landY + (endY - landY) * scrollY
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i]
        const slot = L.slot[i]
        const t = calm ? seg(p, PHASE.calmIn[0], PHASE.calmIn[1]) : gridCard(p, i)
        if (t <= 0) {
          el.style.opacity = "0"
          el.style.pointerEvents = "none"
          continue
        }
        const img = el.firstElementChild as HTMLElement
        if (calm) {
          el.style.opacity = String(t)
          el.style.transform = "translate(" + px(slot.x) + "," + px(baseY + slot.y) + ")"
          el.style.clipPath = "none"
          img.style.width = px(L.tw)
          img.style.height = px(L.th)
          el.style.width = px(L.tw)
          el.style.pointerEvents = "auto"
          continue
        }
        // Cinematic orbit: the card flies out of a single stack into a 3D
        // ellipse. Depth comes from the vertical angle, so cards at the bottom
        // of the ring sit in front and larger, while the top ones recede.
        const n = cards.length
        const compact = W < 720
        const orbitX = W / 2
        const orbitY = H * (compact ? 0.54 : 0.5) - scrollY * H * 0.04
        const radiusX = W * (compact ? 0.28 : 0.42)
        const radiusY = H * (compact ? 0.15 : 0.19)
        const cardW = compact ? Math.min(W * 0.42, 210) : Math.min(W * 0.19, 310)
        const cardH = cardW / 1.5
        const angle = (i * Math.PI * 2) / n - Math.PI / 2
        const depth = Math.sin(angle)
        const targetScale = 0.8 + depth * 0.25
        const x = orbitX + Math.cos(angle) * radiusX * t
        const y = orbitY + depth * radiusY * t
        const scale = 0.55 + (targetScale - 0.55) * t
        const tilt = Math.cos(angle) * 15 * t
        // Once the orbit has been read, straighten into an enlarged grid so the
        // six steps and their labels sit square and clear.
        const settle = easeInOut(seg(p, PHASE.gridSettle[0], PHASE.gridSettle[1]))
        const cols = compact ? 2 : 3
        const gapX = L.g * 0.9
        const gridW = (W - 2 * L.g - (cols - 1) * gapX) / cols
        const gridH = gridW / 1.5
        const rows = Math.ceil(n / cols)
        const gapY = gridH * 0.18
        const gridTop = Math.max(L.top, (H - (rows * gridH + (rows - 1) * gapY)) / 2)
        const gx = L.g + (i % cols) * (gridW + gapX) + gridW / 2
        const gy = gridTop + Math.floor(i / cols) * (gridH + gapY) + gridH / 2
        const drawX = x + (gx - x) * settle
        const drawY = y + (gy - y) * settle
        const drawScale = scale + (gridW / cardW - scale) * settle
        const drawTilt = tilt * (1 - settle)
        el.style.transformOrigin = "50% 50%"
        el.style.transform =
          "translate(" + px(drawX - cardW / 2) + "," + px(drawY - cardH / 2) + ") rotate(" + drawTilt.toFixed(3) + "deg) scale(" + drawScale.toFixed(4) + ")"
        el.style.zIndex = String(Math.round((depth + 1) * 100 * (1 - settle) + (i + 1) * settle))
        el.style.clipPath = "none"
        if (el.style.width !== px(cardW)) el.style.width = px(cardW)
        if (img.style.width !== px(cardW)) {
          img.style.width = px(cardW)
          img.style.height = px(cardH)
        }
        el.style.opacity = String(Math.min(1, t * 4))
        img.style.filter = ""
        el.style.pointerEvents = t > 0.85 ? "auto" : "none"
      }

      // Centre copy rides the same phase: in with the orbit, out as it settles.
      if (orbitTitle) {
        const titleIn = easeOut(seg(p, PHASE.grid[0] + 0.03, PHASE.grid[1] + 0.05))
        const titleOut = easeInOut(seg(p, PHASE.gridSettle[0], PHASE.gridSettle[1]))
        orbitTitle.style.opacity = (titleIn * (1 - titleOut)).toFixed(3)
        orbitTitle.style.transform =
          "translate(-50%,-50%) translateY(" + px(-titleOut * 40) + ") scale(" + (0.92 + 0.08 * titleIn - 0.06 * titleOut).toFixed(3) + ")"
      }
    }

    // ---- scroll, autoplay, loop ----
    const target = () => {
      const r = root.getBoundingClientRect()
      const run = r.height - stage.offsetHeight
      return run > 0 ? clamp01(-r.top / run) : 0
    }
    // autoplay only from the top of the scene, and never under reduced motion
    let auto = autoPlay && !reduced && target() < 0.002
    let autoT0 = -1
    const INTRO = 1400
    const stop = () => {
      if (!auto) return
      auto = false
      goal = target()
    }
    let raf = 0
    let last = performance.now()
    const start = last
    const tick = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      if (auto) {
        if (now - start > INTRO) {
          if (autoT0 < 0) autoT0 = now
          goal = autoProgress(now - autoT0)
        } else goal = 0
      } else goal = target()
      if (reduced) cur = goal
      else {
        const k = 1 - Math.exp(-dt / (auto ? 40 : 110))
        cur += (goal - cur) * k
        if (Math.abs(goal - cur) < 0.00005) cur = goal
      }
      draw()
      raf = visible ? requestAnimationFrame(tick) : 0
    }
    // the loop sleeps while the scene is off screen
    let visible = true
    const io = new IntersectionObserver((es) => {
      visible = es[es.length - 1].isIntersecting
      if (visible && !raf) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    })
    io.observe(root)
    const onUser = () => stop()
    const onScroll = () => {
      if (auto && Math.abs(target() - 0) > 0.002) stop()
    }
    window.addEventListener("wheel", onUser, { passive: true })
    window.addEventListener("touchstart", onUser, { passive: true })
    window.addEventListener("keydown", onUser)
    window.addEventListener("scroll", onScroll, { passive: true })
    const ro = new ResizeObserver(() => layout())
    ro.observe(stage)
    layout()
    cur = auto ? 0 : target()
    draw(true)
    root.setAttribute("data-ready", "true")
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener("wheel", onUser)
      window.removeEventListener("touchstart", onUser)
      window.removeEventListener("keydown", onUser)
      window.removeEventListener("scroll", onScroll)
    }
  }, [ready, reduced, autoPlay, greeting, name, ribbon.length, tiles.length])

  const letters = (text: string, delay0: number) =>
    Array.from(text).map((c, i) => (
      <span key={i} className="hrh-ch" style={{ animationDelay: delay0 + i * 0.045 + "s" }}>
        {c === " " ? <span style={{ display: "inline-block", width: "0.12em" }} /> : c}
      </span>
    ))
  const firstWord = greeting.split(" ")[0]
  const restWords = greeting.slice(firstWord.length)

  return (
    <section
      ref={rootRef}
      className={"hrh-root" + (className ? " " + className : "")}
      style={{ height: "calc(" + height + " * " + (screens + 1) + ")", "--hrh-bg": background, "--hrh-fg": foreground } as React.CSSProperties}
      aria-label={greeting + " " + name}
    >
      {fontHref && <link rel="stylesheet" href={fontHref} />}
      <style>{CSS}</style>
      <div ref={stageRef} className="hrh-stage" style={{ height, width: "100%" }}>
        <div ref={viewRef} className="hrh-view">
          <div className="hrh-scene">
            <h1 ref={l1Ref} className="hrh-line" style={{ margin: 0 }} aria-label={greeting + " " + name}>
              <span data-lead="" style={{ display: "inline-block" }}>
                {letters(firstWord + " ", 0.08)}
              </span>
              {letters(restWords.trimStart(), 0.08 + (firstWord.length + 1) * 0.045)}
            </h1>
            <div ref={portRef} className="hrh-port">
              <img src={withTheme(portrait)} alt={portraitAlt} width={480} height={600} style={{ maxWidth: "none" }} draggable={false} />
            </div>
            <div ref={l2Ref} className="hrh-line" aria-hidden="true">
              {letters(name, 0.3)}
            </div>
            <div ref={groupRef} className="hrh-group" aria-hidden="true" style={{ visibility: "hidden" }}>
              <div ref={screwRef} className="hrh-screw">
                {ribbon.flatMap((pr, i) =>
                  Array.from({ length: HELIX.slices * 2 }, (_, j) => (
                    <div key={i + "-" + j} className="hrh-slice" style={{ backgroundImage: "url(" + JSON.stringify(pr.src) + ")" }} />
                  )),
                )}
              </div>
            </div>
          </div>
        </div>

        <div ref={countRef} className="hrh-count">
          <span className="hrh-fade" style={{ display: "block" }}>
            {count}
          </span>
        </div>

        <div ref={gridRef} className="hrh-grid">
          <div ref={orbitRef} className="hrh-orbit-title" aria-hidden="true">
            <p className="hrh-orbit-eyebrow">TRUSTFLOW</p>
            <h2>Paid when it ships</h2>
            <p className="hrh-orbit-sub">
              Agree · Fund · Submit · Review · Release · Track
            </p>
          </div>
          {tiles.map((pr, i) => (
            <div
              key={i}
              className="hrh-card"
              role="button"
              tabIndex={0}
              aria-label={"Explain " + pr.title}
              onClick={() => setSelected(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  setSelected(i)
                }
              }}
            >
              <div className="hrh-card-img">
                <img src={pr.src} alt={pr.title} width={720} height={480} style={{ maxWidth: "none" }} loading="lazy" draggable={false} />
              </div>
            </div>
          ))}
        </div>

        {selected !== null && tiles[selected] ? (
          <div
            className="hrh-detail"
            role="dialog"
            aria-modal="true"
            aria-label={tiles[selected].title + " explained"}
            onClick={() => setSelected(null)}
          >
            <div className="hrh-detail-panel" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="hrh-detail-close"
                aria-label="Close explanation"
                autoFocus
                onClick={() => setSelected(null)}
              >
                ×
              </button>
              <img src={tiles[selected].src} alt="" width={720} height={480} />
              <p className="hrh-detail-index">
                {(selected + 1).toString().padStart(2, "0")} / {tiles.length.toString().padStart(2, "0")}
              </p>
              <h2>{tiles[selected].title}</h2>
              <p>{tiles[selected].detail ?? "Milestone escrow, explained."}</p>
            </div>
          </div>
        ) : null}

        <div ref={footRef} className="hrh-foot">
          <div className="hrh-foot-main">
            <dl className="hrh-facts hrh-fade">
              <div>
                <dt>Escrow</dt>
                <dd>On-chain</dd>
              </div>
              <div>
                <dt>Payout</dt>
                <dd>Per approval</dd>
              </div>
              <div>
                <dt>Network</dt>
                <dd>Arbitrum Sepolia</dd>
              </div>
            </dl>
            <p className="hrh-bio hrh-fade">{bio}</p>
          </div>
          <span className="hrh-hint hrh-fade">{scrollHint}</span>
        </div>

        <nav className="hrh-nav hrh-fade" aria-label="Main">
          <Link className="hrh-brand" href="/">{brand}</Link>
          <div className="hrh-links">
            {links.map((l) =>
              l.items && l.items.length ? (
                <div className="hrh-menu" key={l.label}>
                  <button type="button" className="hrh-menu-btn" aria-haspopup="true">
                    {l.label}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                  <div className="hrh-drop">
                    {l.items.map((item) => (
                      <a key={item.label} href={item.href}>
                        <span className="hrh-drop-title">{item.label}</span>
                        <span className="hrh-drop-desc">{item.description}</span>
                      </a>
                    ))}
                  </div>
                </div>
              ) : (
                <a key={l.label} href={l.href}>{l.label}</a>
              ),
            )}
          </div>
          <div className="hrh-actions">
            {signIn ? (
              onSignIn ? (
                <button type="button" className="hrh-signin" onClick={onSignIn}>{signIn.label}</button>
              ) : (
                <a className="hrh-signin" href={signIn.href}>{signIn.label}</a>
              )
            ) : null}
            <button
              type="button"
              className="hrh-theme"
              onClick={toggleHomeTheme}
              aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
              title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            >
              {theme === "light" ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              )}
            </button>
            <details className="hrh-mobile">
              <summary aria-label="Open navigation menu">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </summary>
              <div className="hrh-mobile-panel">
                {links.map((l) =>
                  l.items && l.items.length ? (
                    <div key={l.label}>
                      <span className="hrh-mobile-group">{l.label}</span>
                      {l.items.map((item) => (
                        <a key={item.label} href={item.href}>{item.label}</a>
                      ))}
                    </div>
                  ) : (
                    <a key={l.label} href={l.href}>{l.label}</a>
                  ),
                )}
                {signIn ? (
                  onSignIn ? (
                    <button type="button" onClick={onSignIn}>{signIn.label}</button>
                  ) : (
                    <a href={signIn.href}>{signIn.label}</a>
                  )
                ) : null}
              </div>
            </details>
            <a className="hrh-cta" href={cta.href}>{cta.label}</a>
          </div>
        </nav>
      </div>
    </section>
  )
}
