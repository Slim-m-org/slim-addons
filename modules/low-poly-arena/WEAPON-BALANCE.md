# Weapon balance

Every weapon a player can pick or buy, measured from the same damage, falloff, body-part and pellet code the host runs.
A player has 100 health and no armour here.
All paths are under `web/`.

## The table

Seconds from the first shot to the kill with every shot landing, aimed at the chest or the head, magazine changes included.
A `0.00` is a kill with one shot; a `-` is out of range.
Pellets land where their pattern puts them, so a shotgun's numbers include the pellets that miss.
"Damage a magazine" is a full magazine into a chest at 15 m.
"Effective range" is the furthest a body kill takes at most half again as long as at 5 m while an aimed bullet still stays on a chest.

<!-- table:start -->
| Weapon | 5 m body / head | 15 m body / head | 30 m body / head | 60 m body / head | Damage a magazine (15 m) | Effective range |
|---|---|---|---|---|---|---|
| 7.62 Assault Rifle | 0.66 / 0.33 | 0.66 / 0.33 | 0.66 / 0.33 | 0.77 / 0.33 | 450 | 109 m |
| 9mm SMG | 0.58 / 0.33 | 0.65 / 0.39 | 0.91 / 0.52 | 1.04 / 0.58 | 414 | 18 m |
| 5.56 Burst Carbine | 0.62 / 0.14 | 0.62 / 0.14 | 0.62 / 0.14 | 0.96 / 0.48 | 432 | 41 m |
| 7.62 Marksman Rifle | 0.64 / 0.32 | 0.64 / 0.32 | 0.64 / 0.32 | 0.64 / 0.32 | 380 | 220 m |
| Rotary Chaingun | 0.78 / 0.57 | 0.78 / 0.57 | 0.82 / 0.72 | 1.09 / 0.87 | 1440 | 10 m |
| Belt-fed LMG | 0.70 / 0.42 | 0.70 / 0.42 | 0.70 / 0.42 | 0.84 / 0.56 | 1360 | 26 m |
| .338 Bolt Sniper | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 525 | 400 m |
| 12-Gauge Pump | 0.00 / 0.00 | 7.40 / 8.00 | 87.00 / 52.20 | - / - | 65 | 7 m |
| 9mm Pistol | 0.80 / 0.40 | 1.00 / 0.40 | 1.20 / 0.60 | 1.60 / 0.80 | 231 | 35 m |
| .50 Hand Cannon | 0.62 / 0.00 | 1.24 / 0.62 | 1.24 / 0.62 | 1.86 / 0.62 | 291 | 12 m |
| Crossbow | 1.30 / 0.00 | 1.30 / 0.00 | 1.30 / 0.00 | 1.30 / 0.00 | 85 | 170 m |
| Auto Shotgun | 0.00 / 0.00 | 2.10 / 2.40 | 40.50 / 28.00 | - / - | 185 | 7 m |
| .50 Heavy Rifle | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 1900 | 300 m |
| Energy Rifle | 0.19 / 0.10 | 0.19 / 0.10 | 0.19 / 0.10 | 0.29 / 0.10 | 2380 | 65 m |
<!-- table:end -->

The three last rows are prizes from the mystery crate in the zombie mode and never meet a player in a fight; they are listed so their strength is on record, and the band tests leave them out.

Regenerate it after changing a number in `src/combat.ts`:

```
node --experimental-transform-types --disable-warning=ExperimentalWarning test/balancedoc.ts
```

`test/balancebands.test.ts` fails when this table is stale.

## The bands it holds

`test/balancebands.test.ts` enforces these, with every shot landing and again with a simulated player whose aim wobbles (`test/balance.ts`):

- The SMG kills faster than the rifle inside 10 m; the rifle is faster past 30 m.
- Only the bolt sniper, the crate rifle and a blast at arm reach kill with one body shot. A leg shot from the sniper does not.
- The pistols never out-damage an automatic primary at any range, and never kill faster than every primary.
- Shotguns fall off hard: at 30 m a pull does under a tenth of what it does at 5 m.
- Nothing a player can choose is the fastest in every band (5, 15, 30 and 60 m, moving and aimed, head and body).
- In the 5v5 bomb shop no cheaper gun kills faster than a dearer one at every range.

## Why the numbers are what they are

- Rifle 15 damage (was 14): seven body shots instead of eight, so the all-rounder is not out-traded by the cheaper burst carbine at range. It loses a quarter of its damage between 35 and 100 m.
- SMG 10 damage (was 9) with falloff from 10 m to 60 % at 35 m: it now clearly wins up close and clearly loses past 30 m, instead of being close to the rifle everywhere.
- Pistol 20 damage (was 22) with falloff from 12 m: at 22 it had more damage a second at 60 m than the rifle had. The reserve went up a magazine so a load still lasts.
- Hand cannon falloff from 12 m: two body shots kill only up close, so a 600 sidearm is not a better rifle at 15 m. A head shot still kills to 12 m.
- Bolt sniper 105 damage (was 75), legs 0.75: one chest shot kills, as a 4700 gun should; a leg does not. The hip error doubled (8 degrees) so a shot without the scope is a gamble, and the reserve dropped to four magazines.
- Burst carbine falloff from 25 m: one burst to the head kills to about 30 m, which is its reason to exist; past that the rifle wins.
- LMG and chaingun keep their damage; they win by magazine, the four-in-a-row fights in `test/balance.test.ts`.
- Mixed rooms: damage is decided by the host, so a room with a 0.13 page in it is consistent whichever version hosts. Magazine sizes, fire rates, tactical reload times, spread and pellet patterns are unchanged, because the host checks those against the shooter.
