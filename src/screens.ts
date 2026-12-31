// Screens: the title (the crane swinging over your skyline), building a tower, the results,
// upgrades, the list of sites, and settings.
import { afterRound } from "./kit/adplan";
import { core } from "./kit/core";
import { icon } from "./kit/icons";
import { keepAwake, rewardedReady, showRewarded } from "./kit/native";
import { askIfDue, noteGoodMoment } from "./kit/review";
import { settingsScreen } from "./kit/settings";
import { sfx, vibrate } from "./kit/sound";
import { go, h, sheet, toast, wait, type Screen } from "./kit/ui";
import { Loop } from "./kit/loop";
import { Site, type Built, type SiteDef } from "./site";

const S = (d: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ic = {
  star: `<svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.3l6.6-.8z" fill="currentColor" stroke="#7a4b12" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  coin: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FFC531" stroke="#B8860B" stroke-width="1.6"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4" stroke="#8a5a00" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`,
  hat: `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16h18v2H3zM5 16a7 7 0 0 1 14 0" fill="#F5B722" stroke="#9A6A00" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 9v4" stroke="#9A6A00" stroke-width="1.3"/></svg>`,
  up: S('<path d="M12 19V5M5 12l7-7 7 7"/>', 20),
  sites: S('<path d="M3 21h18M5 21V9l4-2v14M9 21V5l6-2v18M15 21V11l4 2v8"/>', 20),
  sky: S('<path d="M12 3l3 6H9zM9 9v12M15 9v12M9 15h6"/>', 20),
  people: S('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14.5 14.4c2.8-.5 6.5 1.2 6.5 5.6"/>', 18),
};

const PRIVACY = "https://anuragstpl.github.io/craneday/privacy/";

interface UpgradeInfo {
  what: "steady" | "hats" | "magnet";
  have: number;
  max: number;
  price: number | null;
}
interface State {
  level: number;
  stars: number;
  starsByLevel: number[];
  coins: number;
  upgrades: UpgradeInfo[];
  residents: number;
  floors: number;
  skyline: Built[];
  skyBest: number;
  canDouble: boolean;
}

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const coinRow = (n: number) => h("span", { class: "coins" }, h("span", { html: ic.coin }), h("b", { id: "coin-n" }, String(n)));
const backRow = (title: string, back: () => void, extra?: HTMLElement) =>
  h("div", { class: "row", style: { marginBottom: "14px" } }, h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: back }), h("h2", { class: "grow" }, title), extra ?? null);

// ---- title --------------------------------------------------------------------------------

export function titleScreen(): Screen {
  let site: Site | null = null;
  let loop: Loop | null = null;
  return {
    banner: true,
    render() {
      return h("div", { class: "screen title" },
        h("div", { class: "title-stage" }, h("canvas", { id: "demo" })),
        h("div", { class: "title-top" }, h("div", { id: "coins-top" }), h("div", { class: "grow" }), h("button", { class: "icon-btn glass", "aria-label": "Settings", html: icon.gear, onclick: () => go(settings()) })),
        h("div", { class: "spacer" }),
        h("div", { class: "title-card" },
          h("div", { class: "logo" }, h("span", { class: "l1" }, "Crane"), h("span", { class: "l2" }, "Day")),
          h("p", { class: "tag" }, "Drop it perfect. Build it tall."),
          h("div", { class: "col", id: "title-buttons" }),
        ),
      );
    },
    async mounted(root) {
      const st = await core<State>("state");
      root.querySelector("#coins-top")!.append(coinRow(st.coins));
      root.querySelector("#title-buttons")!.append(
        h("button", { class: "btn primary wide big", id: "btn-play", onclick: () => go(buildScreen({ n: st.level })) }, h("span", { html: icon.play }), ` Build · Site ${st.level}`),
        h("button", { class: "btn wide sky", id: "btn-sky", onclick: () => go(buildScreen({ sky: true })) }, h("span", { html: ic.sky }), " Sky High", st.skyBest ? h("small", {}, ` · best ${st.skyBest}`) : null),
        h("div", { class: "row" },
          h("button", { class: "btn wide", id: "btn-upgrades", onclick: () => go(upgradesScreen()) }, h("span", { html: ic.up }), " Upgrades"),
          st.level > 1 ? h("button", { class: "btn wide", onclick: () => go(sitesScreen(st)) }, h("span", { html: ic.sites }), " Sites") : null,
        ),
        h("div", { class: "row stats" }, h("span", {}, h("b", {}, st.residents.toLocaleString()), " residents"), h("span", {}, h("b", {}, String(st.skyline.length)), st.skyline.length === 1 ? " tower" : " towers"), h("span", {}, h("b", {}, String(st.stars)), " stars")),
      );
      if (!webglOk()) return;
      site = new Site(root.querySelector<HTMLCanvasElement>("#demo")!, { landed() {}, missed() {}, toppled() {} });
      const def = await core<SiteDef>("site", { n: st.level });
      site.load({ ...def, time: "golden" }, st.skyline);
      site.idle = true;
      site.wide = true;
      loop = new Loop((dt) => site?.step(dt, false));
      loop.start();
    },
    leave() {
      loop?.stop();
      site?.dispose();
    },
  };
}

function settings(): Screen {
  return settingsScreen({
    about: "Crane Day. Time each drop from the swinging crane, stack the floors straight and build a whole skyline. Made by AIPATH DIGINEXT.",
    privacy: PRIVACY,
    onReset: async () => void (await core("reset")),
    back: () => go(titleScreen()),
    backIcon: icon.back,
  });
}

function sitesScreen(st: State): Screen {
  return {
    banner: true,
    render() {
      const grid = h("div", { class: "levels" });
      for (let n = st.level; n >= 1; n--) {
        const s = st.starsByLevel[n - 1] ?? 0;
        grid.append(h("button", { class: `lvl ${n === st.level ? "now" : ""}`, onclick: () => go(buildScreen({ n })) }, h("b", {}, String(n)), h("span", { class: "st" }, "★".repeat(s) + "☆".repeat(n === st.level ? 0 : 3 - s))));
      }
      return h("div", { class: "screen" }, backRow("Sites", () => go(titleScreen())), grid);
    },
    back: () => (go(titleScreen()), true),
  };
}

// ---- upgrades -----------------------------------------------------------------------------

const UP_TEXT = {
  steady: { name: "Steady hook", note: "The hook swings 6% slower" },
  hats: { name: "Extra hard hat", note: "One more miss allowed on every tower" },
  magnet: { name: "Magnet", note: "Near-perfect drops snap straight more often" },
};

export function upgradesScreen(back: () => void = () => go(titleScreen())): Screen {
  let root: HTMLElement;
  const draw = async () => {
    const st = await core<State>("state");
    root.replaceChildren(
      backRow("Upgrades", back, coinRow(st.coins)),
      ...st.upgrades.map((u) =>
        h("div", { class: "up-card" },
          h("div", { class: "grow" }, h("b", {}, UP_TEXT[u.what].name), h("small", {}, UP_TEXT[u.what].note), h("div", { class: "pips" }, Array.from({ length: u.max }, (_, i) => h("i", { class: i < u.have ? "on" : "" })))),
          u.price === null
            ? h("span", { class: "maxed" }, "Max")
            : h("button", {
                class: `btn ${st.coins >= u.price ? "primary" : ""}`,
                id: `up-${u.what}`,
                onclick: async () => {
                  try {
                    await core("upgrade", { what: u.what });
                    sfx.coin();
                    void draw();
                  } catch (e) {
                    sfx.bad();
                    toast(String((e as Error).message || e));
                  }
                },
              }, h("span", { html: ic.coin }), ` ${u.price}`),
        ),
      ),
      h("p", { class: "muted", style: { marginTop: "10px", fontSize: "14px" } }, "Coins come from the residents who move into every tower you build: more for perfect drops."),
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: () => void draw(),
    back: () => (back(), true),
  };
}

// ---- building -----------------------------------------------------------------------------

export type Which = { n: number } | { sky: true };

export function buildScreen(which: Which): Screen {
  let site: Site | null = null;
  let loop: Loop | null = null;
  let def: SiteDef;
  let root: HTMLElement;
  let ended = false;
  let paused = false;
  let secondChance = true;
  let people = 0;
  const sky = "sky" in which;

  const pop = (x: number, y: number, text: string, cls = "") => {
    const el = h("div", { class: `pop ${cls}`, style: { left: `${x}px`, top: `${y}px` } }, text);
    root.append(el);
    setTimeout(() => el.remove(), 1100);
  };
  const hud = () => {
    if (!site) return;
    root.querySelector("#floors")!.textContent = def.target ? `${site.height} / ${def.target}` : `${site.height}`;
    root.querySelector<HTMLElement>("#fbar")!.style.width = def.target ? `${(site.height / def.target) * 100}%` : "0";
    root.querySelector("#hats")!.replaceChildren(...Array.from({ length: Math.max(0, site.hats) }, () => h("span", { html: ic.hat })));
    root.querySelector("#people")!.textContent = people.toLocaleString();
  };

  async function end(): Promise<void> {
    if (ended || !site) return;
    ended = true;
    const r: any = await core("finish", { ...which, floors: site.height, perfects: site.perfects, lost: site.lost, combo: site.bestCombo });
    if (r.passed) {
      sfx.great();
      vibrate(50);
    } else sfx.whistle();
    await wait(r.passed ? 1600 : 900);
    await afterRound();
    if (r.stars === 3) noteGoodMoment(1);
    showResult(r);
  }

  function showResult(r: any): void {
    const stars = sky ? null : h("div", { class: "stars" }, [0, 1, 2].map((i) => h("span", { class: `s ${i < r.stars ? "on" : ""}`, style: { animationDelay: `${0.15 + i * 0.18}s` }, html: ic.star })));
    const coinsLine = h("p", { class: "coins-line" }, h("span", { html: ic.coin }), h("b", { id: "won" }, ` +${r.coins}`), " coins");
    const dbl = r.coins > 0 && rewardedReady()
      ? h("button", {
          class: "btn reward wide",
          id: "btn-double",
          onclick: async () => {
            if (!(await showRewarded())) return toast("The video didn't finish, so no bonus this time");
            await core("double");
            sfx.coin();
            (root.querySelector("#won") as HTMLElement).textContent = ` +${r.coins * 2}`;
            dbl!.remove();
          },
        }, h("span", { html: icon.ad }), " Double coins")
      : null;
    const headline = sky ? (r.record ? "New record!" : `${r.floors} floors high`) : r.passed ? (r.stars === 3 ? "Topped out, perfectly!" : "Topped out!") : "Out of hard hats";
    const sub = sky
      ? `Best ever: ${r.skyBest} floors · ${r.residents} residents`
      : `${r.floors} of ${r.target} floors · ${r.residents} residents moved in`;
    const next = sky
      ? h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(buildScreen(which)) }, "Build again")
      : r.passed
        ? h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(buildScreen({ n: r.next })) }, `Next · Site ${r.next}`)
        : h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(buildScreen(which)) }, "Try again");
    root.append(
      h("div", { class: "result on" },
        h("div", { class: "result-card" },
          stars,
          h("h2", {}, headline),
          h("p", {}, sub),
          coinsLine,
          h("div", { class: "col", style: { marginTop: "12px" } },
            dbl,
            next,
            h("div", { class: "row" },
              h("button", { class: "btn wide", onclick: () => go(upgradesScreen(() => go(titleScreen()))) }, h("span", { html: ic.up }), " Upgrades"),
              h("button", { class: "btn wide ghost", onclick: () => go(titleScreen()) }, "Menu"),
            ),
          ),
        ),
      ),
    );
    sfx.coin();
    askIfDue(4);
  }

  async function outOfHats(): Promise<void> {
    if (!site || ended) return;
    if (secondChance && rewardedReady() && (!def.target || site.height < def.target)) {
      secondChance = false;
      paused = true;
      const pick = await sheet(h("div", {}, h("h2", {}, "Out of hard hats!"), h("p", { class: "muted" }, `${site.height} floors up${def.target ? ` of ${def.target}` : ""}. Watch a short video for one more?`)), [
        { label: "One more hard hat (video)", value: "go", kind: "reward" },
        { label: "Finish here", value: "end" },
      ]);
      paused = false;
      if (pick === "go" && (await showRewarded())) {
        site.addHat();
        sfx.good();
        hud();
        return;
      }
    }
    void end();
  }

  const down = (e: PointerEvent) => {
    if (ended || paused || !site) return;
    if ((e.target as HTMLElement).closest("button")) return;
    if (site.drop()) {
      sfx.whoosh();
      root.querySelector("#tipline")?.classList.remove("on");
    }
  };

  return {
    banner: false,
    render() {
      root = h("div", { class: "screen play game" },
        h("canvas", { id: "stage" }),
        h("div", { class: "hud" },
          h("button", { class: "icon-btn glass", "aria-label": "Back", html: icon.back, onclick: () => go(titleScreen()) }),
          h("div", { class: "grow center" }, h("div", { class: "floors-pill" }, h("b", { id: "floors" }, "0"), h("div", { class: "fbar" }, h("i", { id: "fbar" })))),
          h("div", { class: "hats", id: "hats" }),
        ),
        h("div", { class: "people" }, h("span", { html: ic.people }), h("b", { id: "people" }, "0")),
        h("div", { class: "tipline on", id: "tipline" }, "Tap to drop the floor"),
      );
      root.addEventListener("pointerdown", down);
      return root;
    },
    async mounted() {
      keepAwake(true);
      if (!webglOk()) {
        root.append(h("div", { class: "result on" }, h("div", { class: "result-card" }, h("h2", {}, "3D isn't available"), h("p", {}, "This phone can't draw 3D right now. Try restarting the app."))));
        return;
      }
      let st: State;
      try {
        [def, st] = await Promise.all([core<SiteDef>("site", which as Record<string, unknown>), core<State>("state")]);
      } catch (e) {
        toast(String((e as Error).message || e));
        return go(titleScreen());
      }
      site = new Site(root.querySelector<HTMLCanvasElement>("#stage")!, {
        landed(perfect, combo, floors, x, y) {
          people += 10 + (perfect ? 5 : 0);
          if (perfect) {
            sfx.good();
            vibrate(20);
            pop(x, y - 20, combo >= 2 ? `Perfect ×${combo}!` : "Perfect!", "big");
          } else {
            sfx.thud();
            vibrate(10);
          }
          if (def.target && floors >= def.target) {
            pop(x, y - 60, "Topped out!", "grow");
            void wait(1200).then(end);
          }
          hud();
        },
        missed(x, y) {
          sfx.bad();
          vibrate(60);
          pop(x, y, "Missed!", "lost");
          hud();
          if (site && site.hats <= 0) void wait(1100).then(outOfHats);
        },
        toppled(lost, x, y) {
          sfx.bad();
          vibrate(120);
          pop(x, y, lost > 1 ? `${lost} floors fell!` : "It toppled!", "lost");
          hud();
          if (site && site.hats <= 0) void wait(1600).then(outOfHats);
        },
      });
      site.load(def, st.skyline);
      root.querySelector("#tipline")!.textContent = sky ? "Sky High · build as tall as you can" : `${def.name} · ${def.target} floors · tap to drop`;
      setTimeout(() => root.querySelector("#tipline")?.classList.contains("on") && (root.querySelector("#tipline")!.textContent = "Tap to drop the floor"), 2500);
      (window as any).__round = { site, end, get people() { return people; } };
      hud();
      loop = new Loop((dt) => {
        if (!site) return;
        site.step(paused ? 0 : dt, !paused && !ended);
      });
      loop.start();
    },
    leave() {
      keepAwake(false);
      loop?.stop();
      site?.dispose();
      site = null;
      (window as any).__round = null;
    },
    back: () => (go(titleScreen()), true),
  };
}
