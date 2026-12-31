# Crane Day

A building game for Android and iOS. A tower crane swings a new floor back and forth on its
cable; tap to drop it. Land it square on the floor below and it snaps in as a perfect drop;
land it off-centre and the overhang is all the next floor has to stand on. Lean too far and
the top of the tower topples, costing a hard hat. Reach the site's target height to top out
and move the residents in.

Every site is a new building in a new style (brick mill, pastel flats, glass offices, deco,
a hotel, a tower), with more swing, more speed, sliding floors and wind as you go. Finished
towers stand on the skyline behind the next site. Sky High is the endless tower: no target,
just a record. Coins buy steadier cables, spare hard hats and a magnet for wider perfect
drops.

The rules live in the Rust core: site difficulty, stars (topped out, no hats lost, half the
drops perfect), residents and coins, upgrades, the skyline and the Sky High record. The
crane, cable and tower are drawn with three.js.

Free, with ads from Google AdMob: a banner on the home screens only (never while building),
an optional video for more hard hats or double coins, and an occasional full-screen ad
between sites (never in the first three, at most every third).

Built with [Tauri 2](https://tauri.app): a Rust core shared by Android and iOS, and a
TypeScript interface drawn with three.js.

## Layout

| Path | What |
| --- | --- |
| `crates/craneday-core` | Sites and their difficulty, Sky High, stars, residents, coins, upgrades, skyline, progress (with tests) |
| `src-tauri` | One `core` command into the Rust rules, and the progress file |
| `src/site.ts` | The scene: tower crane, swinging hook, floors in six styles, landing, perfect snap, toppling, dust, skyline |
| `src/screens.ts` | Title, a site, Sky High, upgrades, sites, settings |
| `src/kit` | Shared game kit: ads (banner, rewarded, interstitial pacing), sound, screens, loop |
| `plugins/mobilekit` | Native side (Kotlin/Swift): AdMob, safe-area insets, system bars, rating prompt |
| `scripts/smoke` | Emulator smoke test and store screenshot run |

## Build

```sh
npm ci
cargo test --manifest-path crates/craneday-core/Cargo.toml
npm run tauri android build -- --debug --apk --target aarch64
```

## Privacy

See [PRIVACY.md](PRIVACY.md). No account, no permissions; progress stays on the phone.
