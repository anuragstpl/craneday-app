// Hooks for the emulator smoke test and store screenshots.
import { core } from "./kit/core";
import { go, wait } from "./kit/ui";
import { buildScreen, titleScreen, upgradesScreen } from "./screens";

type W = Window & Record<string, any>;
async function until(f: () => boolean, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (f()) return true;
    await wait(100);
  }
  return false;
}
const text = () => (document.querySelector("#app .screen") as HTMLElement | null)?.innerText.slice(0, 400) ?? "";

export function installTestHooks(): void {
  const w = window as W;
  w.__g = {
    core,
    text,
    go: { title: () => go(titleScreen()), upgrades: () => go(upgradesScreen()) },
    /** Builds site `n` (0 = Sky High) with the autopilot; stops after `secs` if > 0, else to the end. */
    async auto(n = 1, secs = 0) {
      go(buildScreen(n === 0 ? { sky: true } : { n }));
      if (!(await until(() => !!w.__round?.site))) return "no round";
      w.__round.site.autopilot = true;
      if (secs > 0) {
        await wait(secs * 1000);
        const s = w.__round.site;
        return JSON.stringify({ floors: s.height, perfects: s.perfects, hats: s.hats, lost: s.lost });
      }
      if (!(await until(() => !!document.querySelector("#btn-next"), 240000))) return "no result: " + text();
      await wait(600);
      return text();
    },
  };
}
