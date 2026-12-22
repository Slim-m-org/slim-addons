# Weapon balance

Every weapon a player can pick or buy, measured from the same damage, falloff, body-part and pellet code the host runs.
A player has 100 health.
The first table is without armour; the second is with the armour and helmet the 5v5 shop sells.
All paths are under `web/`.

## The table

Seconds from the first shot to the kill with every shot landing, aimed at the chest or the head, magazine changes included.
A `0.00` is a kill with one shot; a `-` is out of range.
Pellets land where their pattern puts them, so a shotgun's numbers include the pellets that miss.
"Damage a magazine" is a full magazine into a chest at 15 m.
Armour takes half of every body hit until it wears through, and a helmet does the same for the head, so armoured times are the second table's.
"Effective range" is the furthest a body kill takes at most half again as long as at 5 m while an aimed bullet still stays on a chest.

<!-- table:start -->
| Weapon | 5 m body / head | 15 m body / head | 30 m body / head | 60 m body / head | Damage a magazine (15 m) | Effective range |
|---|---|---|---|---|---|---|
| 7.62 Assault Rifle | 0.66 / 0.33 | 0.66 / 0.33 | 0.66 / 0.33 | 0.77 / 0.33 | 450 | 109 m |
| 9mm SMG | 0.58 / 0.33 | 0.58 / 0.33 | 0.91 / 0.52 | 1.04 / 0.58 | 484 | 18 m |
| 5.56 Burst Carbine | 0.62 / 0.14 | 0.62 / 0.14 | 0.62 / 0.48 | 0.96 / 0.48 | 432 | 43 m |
| 7.62 Marksman Rifle | 0.64 / 0.32 | 0.64 / 0.32 | 0.64 / 0.32 | 0.64 / 0.32 | 460 | 220 m |
| Rotary Chaingun | 0.78 / 0.57 | 0.78 / 0.57 | 0.82 / 0.72 | 1.05 / 0.92 | 1440 | 10 m |
| Belt-fed LMG | 0.70 / 0.42 | 0.70 / 0.42 | 0.70 / 0.42 | 0.84 / 0.56 | 1360 | 26 m |
| .338 Bolt Sniper | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 525 | 400 m |
| 12-Gauge Pump | 0.00 / 0.00 | 6.80 / 8.00 | 81.80 / 40.60 | - / - | 65 | 7 m |
| 9mm Pistol | 0.80 / 0.40 | 1.00 / 0.40 | 1.20 / 0.60 | 1.60 / 0.80 | 231 | 34 m |
| .50 Hand Cannon | 0.62 / 0.00 | 1.24 / 0.62 | 1.24 / 0.62 | 1.86 / 0.62 | 291 | 12 m |
| Crossbow | 0.70 / 0.00 | 0.70 / 0.00 | 0.70 / 0.00 | 0.70 / 0.00 | 85 | 170 m |
| Auto Shotgun | 0.00 / 0.00 | 2.10 / 2.70 | 43.00 / 20.40 | - / - | 185 | 7 m |
| .50 Heavy Rifle | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 1900 | 300 m |
| Energy Rifle | 0.19 / 0.10 | 0.19 / 0.10 | 0.19 / 0.10 | 0.29 / 0.10 | 2380 | 65 m |

| Weapon | 5 m armoured body / helmeted head | 15 m armoured body / helmeted head | 30 m armoured body / helmeted head | 60 m armoured body / helmeted head |
|---|---|---|---|---|
| 7.62 Assault Rifle | 1.32 / 0.66 | 1.32 / 0.66 | 1.32 / 0.66 | 1.54 / 0.77 |
| 9mm SMG | 1.04 / 0.65 | 1.23 / 0.65 | 1.56 / 1.04 | 2.14 / 1.23 |
| 5.56 Burst Carbine | 1.58 / 0.62 | 1.58 / 0.62 | 1.58 / 0.62 | 1.92 / 1.03 |
| 7.62 Marksman Rifle | 1.28 / 0.64 | 1.28 / 0.64 | 1.28 / 0.64 | 1.28 / 0.64 |
| Rotary Chaingun | 1.14 / 0.96 | 1.14 / 0.96 | 1.27 / 1.05 | 1.81 / 1.27 |
| Belt-fed LMG | 1.54 / 0.98 | 1.54 / 0.98 | 1.54 / 0.98 | 1.68 / 1.12 |
| .338 Bolt Sniper | 1.25 / 0.00 | 1.25 / 0.00 | 1.25 / 0.00 | 1.25 / 0.00 |
| 12-Gauge Pump | 0.60 / 0.60 | 15.60 / 15.60 | 81.80 / 81.80 | - / - |
| 9mm Pistol | 1.80 / 0.80 | 1.80 / 1.00 | 3.75 / 1.20 | 4.55 / 1.60 |
| .50 Hand Cannon | 1.86 / 0.62 | 2.48 / 1.24 | 2.48 / 1.24 | 5.50 / 1.86 |
| Crossbow | 1.40 / 0.70 | 1.40 / 0.70 | 1.40 / 0.70 | 1.40 / 0.70 |
| Auto Shotgun | 0.30 / 0.30 | 6.10 / 6.70 | 43.00 / 43.00 | - / - |
| .50 Heavy Rifle | 0.60 / 0.00 | 0.60 / 0.00 | 0.60 / 0.00 | 0.60 / 0.00 |
| Energy Rifle | 0.47 / 0.29 | 0.47 / 0.29 | 0.47 / 0.29 | 0.47 / 0.29 |
<!-- table:end -->

The three last rows of each table are prizes from the mystery crate in the zombie mode and never meet a player in a fight; they are listed so their strength is on record, and the band tests leave them out.

Regenerate it after changing a number in `src/combat.ts`:

```
node --experimental-transform-types --disable-warning=ExperimentalWarning test/balancedoc.ts
```

`test/balancebands.test.ts` fails when this table is stale.

## The bands it holds

`test/balancebands.test.ts` enforces these, with every shot landing and again with a simulated player (`test/balance.ts`) who has wobbling aim, the game's own recoil patterns, and the longer reload from an empty magazine:

- The SMG kills at least a tenth faster than the rifle at 4, 6, 8 and 10 m, against no armour and against armour.
  Against a helmet that lead holds with real aim only at 4 and 6 m, because the helmet takes away the head hits a spray lives on.
- The rifle is faster than the SMG past 30 m, whatever the target wears.
- Only the bolt sniper, the crate rifle and a blast at arm reach kill with one body shot, and only without armour.
  A leg shot from the sniper does not, and against armour the sniper needs two chest shots or one to the head.
- The marksman rifle kills faster than the rifle at every range when every shot lands, and by a fifth or more at 60 m with real aim.
- The pistols never out-damage an automatic primary at any range, and never kill faster than every primary.
- Shotguns fall off hard: at 30 m a pull does under a tenth of what it does at 5 m.
- Nothing a player can choose is the fastest in every band (5, 15, 30 and 60 m, moving and aimed, head and body).

In the 5v5 shop a cheaper gun never beats a dearer one by more than a tenth at 5, 15, 30 or 60 m, bare, armoured or helmeted, except where its class says so:

- The SMG (1200) may beat anything to 15 m.
- The pump (1300) may beat anything to 7 m, and the SMG beats the pump past that.
- Anything may beat the bolt sniper (4700) to 15 m.
- The rifle (2700) may beat the marksman rifle (3100) to 10 m, where the marksman's slow, scoped shots are a poor fit.

## Why the numbers are what they are

- Rifle 15 damage (was 14): seven body shots instead of eight. It loses a quarter of its damage between 35 and 100 m.
- SMG 11 damage (was 9) with falloff from 14 m to 55 % at 35 m, a lighter kick and a tighter hip: it wins up close by a margin that can be felt, and clearly loses past 30 m.
- Marksman rifle 46 damage (was 38) and a lighter kick: at 38 it needed as many armoured hits as made the cheaper rifle the better buy at every range. It now needs five where the rifle needs thirteen. The reserve is five magazines, so a full load is worth what the others are.
- Pistol 20 damage (was 22) with falloff from 12 m: at 22 it had more damage a second at 60 m than the rifle had. The reserve went up a magazine so a load still lasts.
- Hand cannon falloff from 12 m: two body shots kill only up close, so a 600 sidearm is not a better rifle at 15 m. A head shot without a helmet still kills to 12 m.
- Bolt sniper 105 damage (was 75), legs 0.75: one chest shot kills somebody without armour; a leg shot does not. The hip error doubled (8 degrees) so a shot without the scope is a gamble, and the reserve dropped to four magazines.
- Burst carbine falloff from 25 m and a lighter kick: its pattern now climbs across bursts, which the old kick turned into a miss. One burst to a bare head kills to about 30 m, which is its reason to exist.
- LMG and chaingun keep their damage; they win by magazine, the four-in-a-row fights in `test/balance.test.ts`.
- Mixed rooms: damage is decided by the host, so a room with a 0.13 page in it is consistent whichever version hosts. Magazine sizes, fire rates, tactical reload times, spread and pellet patterns are unchanged, because the host checks those against the shooter.
