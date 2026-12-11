# JavaPVP for Bedrock – Waffen

_Diese Datei wird von `scripts/generate_content.py` erzeugt._

Abklingzeit = 20 / Angriffe pro Sekunde (in Ticks). Ein Schlag macht
`Schaden × (0,2 + 0,8 × Aufladung²)`; die Aufladung ist `(Ticks seit dem letzten Schlag + 0,5) / Abklingzeit`, höchstens 1.
Mit *Java-Schaden* wird zu jedem Treffer die Differenz zwischen Java- und Bedrock-Wert addiert.

| Waffe | ID für `/jp:speed` | Angriffe/s | Abklingzeit | Java-Schaden | Bedrock-Schaden | Schwungangriff |
|---|---|---|---|---|---|---|
| Holzschwert | `wooden_sword` | 1,6 | 0,62 s (12,5 Ticks) | 4 | 5 | ja |
| Steinschwert | `stone_sword` | 1,6 | 0,62 s (12,5 Ticks) | 5 | 6 | ja |
| Kupferschwert | `copper_sword` | 1,6 | 0,62 s (12,5 Ticks) | 5 | – | ja |
| Eisenschwert | `iron_sword` | 1,6 | 0,62 s (12,5 Ticks) | 6 | 7 | ja |
| Goldschwert | `golden_sword` | 1,6 | 0,62 s (12,5 Ticks) | 4 | 5 | ja |
| Diamantschwert | `diamond_sword` | 1,6 | 0,62 s (12,5 Ticks) | 7 | 8 | ja |
| Netheritschwert | `netherite_sword` | 1,6 | 0,62 s (12,5 Ticks) | 8 | 9 | ja |
| Holzaxt | `wooden_axe` | 0,8 | 1,25 s (25 Ticks) | 7 | 4 | – |
| Steinaxt | `stone_axe` | 0,8 | 1,25 s (25 Ticks) | 9 | 5 | – |
| Kupferaxt | `copper_axe` | 0,8 | 1,25 s (25 Ticks) | 9 | – | – |
| Eisenaxt | `iron_axe` | 0,9 | 1,11 s (22,2 Ticks) | 9 | 6 | – |
| Goldaxt | `golden_axe` | 1 | 1 s (20 Ticks) | 7 | 4 | – |
| Diamantaxt | `diamond_axe` | 1 | 1 s (20 Ticks) | 9 | 7 | – |
| Netheritaxt | `netherite_axe` | 1 | 1 s (20 Ticks) | 10 | 8 | – |
| Holzspitzhacke | `wooden_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 2 | 3 | – |
| Steinspitzhacke | `stone_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 3 | 4 | – |
| Kupferspitzhacke | `copper_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 3 | – | – |
| Eisenspitzhacke | `iron_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 4 | 5 | – |
| Goldspitzhacke | `golden_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 2 | 3 | – |
| Diamantspitzhacke | `diamond_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 5 | 6 | – |
| Netheritspitzhacke | `netherite_pickaxe` | 1,2 | 0,83 s (16,7 Ticks) | 6 | 7 | – |
| Holzschaufel | `wooden_shovel` | 1 | 1 s (20 Ticks) | 2,5 | 2 | – |
| Steinschaufel | `stone_shovel` | 1 | 1 s (20 Ticks) | 3,5 | 3 | – |
| Kupferschaufel | `copper_shovel` | 1 | 1 s (20 Ticks) | 3,5 | – | – |
| Eisenschaufel | `iron_shovel` | 1 | 1 s (20 Ticks) | 4,5 | 4 | – |
| Goldschaufel | `golden_shovel` | 1 | 1 s (20 Ticks) | 2,5 | 2 | – |
| Diamantschaufel | `diamond_shovel` | 1 | 1 s (20 Ticks) | 5,5 | 5 | – |
| Netheritschaufel | `netherite_shovel` | 1 | 1 s (20 Ticks) | 6,5 | 6 | – |
| Holzhacke | `wooden_hoe` | 1 | 1 s (20 Ticks) | 1 | 2 | – |
| Steinhacke | `stone_hoe` | 2 | 0,5 s (10 Ticks) | 1 | 3 | – |
| Kupferhacke | `copper_hoe` | 2 | 0,5 s (10 Ticks) | 1 | – | – |
| Eisenhacke | `iron_hoe` | 3 | 0,33 s (6,7 Ticks) | 1 | 4 | – |
| Goldhacke | `golden_hoe` | 1 | 1 s (20 Ticks) | 1 | 2 | – |
| Diamanthacke | `diamond_hoe` | 4 | 0,25 s (5 Ticks) | 1 | 5 | – |
| Netherithacke | `netherite_hoe` | 4 | 0,25 s (5 Ticks) | 1 | 6 | – |
| Dreizack | `trident` | 1,1 | 0,91 s (18,2 Ticks) | 9 | 9 | – |
| Streitkolben | `mace` | 0,6 | keine | 6 | – | – |
| Faust und alle anderen Items | – | 4 | 0,25 s (5 Ticks) | – | – | – |

Der Streitkolben hat **keine Abklingzeit**: Er trifft immer mit voller Kraft.

„–“ beim Bedrock-Schaden: Der Wert ist nicht sicher bekannt, deshalb bleibt der Bedrock-Schaden
dieser Waffe unverändert – Abklingzeit und Schwungangriff gelten trotzdem.

## Standard-Einstellungen

| Einstellung | Standard | Befehl |
|---|---|---|
| Abklingzeit | an | `/jp:cooldown true/false` |
| Schwungangriff | an | `/jp:sweep true/false` |
| Java-Schaden | an | `/jp:javadamage true/false` |
| Java-Krits | an | `/jp:crits true/false` |
| Schwung-Schaden | 1 | `/jp:sweepdamage <zahl>` |
| Attribute-Swap | aus | `/jp:attributeswap true/false` |
| Schild | Schleichen (Bedrock) | `/jp:shield sneak/rightclick/both` |
