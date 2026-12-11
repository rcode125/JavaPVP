# JavaPVP for Bedrock

Add-on für Minecraft **Bedrock Edition 26.3**, für **normale Welten und Realms**. Bringt das Kampfsystem der Java Edition (seit 1.9) nach Bedrock:

- **Angriffs-Abklingzeit bei allen Waffen außer dem Streitkolben (Mace)** – wer zu schnell klickt, macht nur noch wenig Schaden (bis runter auf 20 %)
- **Schwungangriff (Sweeping)** mit Schwertern – ein voll aufgeladener Schlag trifft auch alle Gegner direkt neben dem Ziel
- **Java-Schadenswerte** – Äxte sind stark und langsam, Schwerter schnell (z. B. Diamantaxt 9, Diamantschwert 7)
- **Java-Krits** – kritische Treffer im Fallen nur mit (fast) voller Aufladung
- **Attribute-Swap** wie in Java 1.21 – per Befehl an/aus
- **Schild-Steuerung** per Befehl: Schleichen (Bedrock), Rechtsklick (Java) oder beides
- **Angriffsanzeige** unter dem Fadenkreuz (oder über der Hotbar), wie in Java
- **Befehle** (`/jp:…`), um alles im Spiel einzustellen

## ⬇️ Download (ohne GitHub-Konto)

**[Neueste Version herunterladen](https://github.com/rcode125/JavaPVP/releases/latest)** – dort unter *Assets* die Datei `JavaPVP-<version>.mcaddon` anklicken. Jeder Push auf `main` baut das Add-on, testet es auf einem echten Bedrock-Server und veröffentlicht es automatisch als Release.

👉 **Alle Waffen mit Abklingzeit und Schaden stehen in [WAFFEN.md](WAFFEN.md).**

## Installation – normale Welt

1. Die heruntergeladene `JavaPVP-<version>.mcaddon` öffnen (oder selbst gebaut: `build/JavaPVP-1.1.0.mcaddon`); Minecraft importiert beide Packs.
2. Welt bearbeiten → **Verhaltenspakete**: *JavaPVP for Bedrock Behavior Pack v1.1.0* aktivieren (das Ressourcenpaket wird automatisch mit aktiviert).
3. Es werden **keine Experimente** und **keine Cheats** benötigt.

## Installation – Realm

1. Das `.mcaddon` wie oben importieren.
2. *Realm bearbeiten → Verhaltenspakete* → *JavaPVP for Bedrock Behavior Pack v1.1.0* aktivieren. Alternativ: in einer lokalen Welt aktivieren und über *Welt ersetzen* hochladen.
3. Admin-Befehle funktionieren für Spieler mit **Operator**-Rechten.

Läuft auch zusammen mit **CraftedEffects** (das Fadenkreuz der Auto-Mace bleibt erhalten).

## So funktioniert's

| Regel | Wie in Java |
|---|---|
| Abklingzeit | Jeder Linksklick (Treffer oder daneben) und jeder Hotbar-Wechsel startet sie neu. Dauer = 20 / Angriffe pro Sekunde Ticks, z. B. Schwert 0,62 s, Diamantaxt 1 s, Faust 0,25 s |
| Schaden | `Schaden × (0,2 + 0,8 × Aufladung²)` – halb aufgeladen ≈ 40 %, sofort wieder geschlagen = 20 % |
| Schwungangriff | Nur mit **Schwert**, Aufladung über 90 %, **auf dem Boden** und **ohne Sprinten**. Alle Lebewesen bis 1 Block neben dem Ziel (höchstens 3 Blöcke von dir) bekommen 1 Schaden und werden weggestoßen. Mit Partikel |
| Streitkolben | Keine Abklingzeit – trifft immer mit voller Kraft |
| Attribute-Swap | Wenn an (`/jp:attributeswap true`): Ein Schlag im selben Moment wie ein Hotbar-Wechsel benutzt noch Aufladung und Schaden der **vorherigen** Waffe (z. B. Axt-Schaden, aber mit dem Item, auf das du gewechselt hast). Aus (Standard): Wechseln startet die Abklingzeit neu |
| Krit | Bedrock-Krit (im Fallen) zählt nur bei Aufladung über 90 % |
| Java-Schaden | Zu jedem Treffer kommt die Differenz Java − Bedrock der Waffe dazu (Verzauberungen und Stärke bleiben, wie sie sind) |

## Schild

| Befehl | Schild geht hoch mit |
|---|---|
| `/jp:shield sneak` | Schleichen – wie immer in Bedrock (Standard) |
| `/jp:shield rightclick` | Rechtsklick (Handy: Tippen) – wie in Java; Schleichen blockt **nicht** mehr |
| `/jp:shield both` | Schleichen und Rechtsklick |

Grenzen von Bedrock: Scripts sehen nur den Klick, nicht das Gedrückthalten. Ein Rechtsklick hält das Schild deshalb **1 Sekunde** oben, jeder weitere Klick verlängert. Das Schild sieht dabei nicht hochgehoben aus. Im Rechtsklick-Modus wird das Schleichen-Blocken nur gegen **Spieler** aufgehoben (Mob-Treffer blockt das Schleichen weiterhin). Eine Axt schaltet ein per Rechtsklick gehobenes Schild 5 s lang aus.

Bedrock hat keine *Schwungkraft*-Verzauberung, deshalb macht der Schwung immer den Java-Grundschaden 1 (mit `/jp:sweepdamage` änderbar).

## Angriffsanzeige

Solange deine Waffe auflädt, erscheint unter dem Fadenkreuz ein kleiner Balken. Jeder Spieler kann sie selbst umstellen:

| Befehl | Wirkung |
|---|---|
| `/jp:indicator crosshair` | Balken unter dem Fadenkreuz (Standard) |
| `/jp:indicator actionbar` | Balken `⚔ ▮▮▮▮▮` über der Hotbar |
| `/jp:indicator off` | keine Anzeige |

## Befehle

| Befehl | Wer | Wirkung |
|---|---|---|
| `/jp:list` | alle | Einstellungen und Abklingzeit jeder Waffe |
| `/jp:indicator <crosshair/actionbar/off>` | alle | eigene Angriffsanzeige |
| `/jp:cooldown <true/false>` | Operator | Abklingzeit an/aus |
| `/jp:sweep <true/false>` | Operator | Schwungangriff an/aus |
| `/jp:javadamage <true/false>` | Operator | Java-Schadenswerte an/aus |
| `/jp:crits <true/false>` | Operator | Krits nur aufgeladen an/aus |
| `/jp:sweepdamage <zahl>` | Operator | Schaden des Schwungs (Standard 1) |
| `/jp:attributeswap <true/false>` | Operator | Attribute-Swap an/aus (Standard aus) |
| `/jp:shield <sneak/rightclick/both>` | Operator | wie das Schild hochgeht |
| `/jp:speed <waffe> [angriffe/s]` | Operator | Abklingzeit einer Waffe ändern, ohne Wert zurück auf Java |
| `/jp:reset` | Operator | alles auf Standard |

Einstellungen werden in der Welt gespeichert und bleiben nach einem Neustart erhalten.

## Spieltest-Checkliste

- [ ] Schnell hintereinander schlagen → deutlich weniger Schaden, Balken unter dem Fadenkreuz läuft
- [ ] Warten, bis der Balken weg ist → voller Schaden; Diamantaxt trifft härter als Diamantschwert
- [ ] Schwert, stehen, aufgeladen in eine Gruppe Mobs schlagen → Nachbarn bekommen 1 Schaden + Partikel
- [ ] Beim Sprinten oder im Sprung → kein Schwung; mit Axt → nie Schwung
- [ ] Hotbar wechseln → Abklingzeit startet neu
- [ ] Mace schnell hintereinander → jedes Mal voller Schaden, kein Balken
- [ ] `/jp:attributeswap true`, Axt aufladen, im Schlag auf ein anderes Item wechseln → Axt-Schaden
- [ ] `/jp:shield rightclick` → Schleichen blockt Spieler nicht mehr, Rechtsklick mit Schild blockt
- [ ] `/jp:indicator actionbar` → Balken über der Hotbar
- [ ] `/jp:cooldown false` als Operator → Spam-Klicks machen vollen Schaden; als normaler Spieler → nicht erlaubt
- [ ] Zusammen mit CraftedEffects: Auto-Mace-Fadenkreuz erscheint noch

Bei Problemen hilft der Content-Log (*Einstellungen → Creator → Content-Log aktivieren*). Alle Meldungen des Add-ons beginnen mit `[JavaPVP]`.

## Für Entwickler

```bash
python3 scripts/build_addon.py
```

- `scripts/generate_content.py` ist die **einzige Quelle** für die Waffentabelle. Er erzeugt `behavior_pack/scripts/data.js`, die Angriffsanzeige (HUD + Texturen), den Schwung-Partikel, die Sprachdateien und `WAFFEN.md`.
- `scripts/build_addon.py` ruft den Generator auf, prüft Manifeste, Waffentabelle, HUD, Partikel und die JavaScript-Syntax und packt dann `build/JavaPVP-<version>.mcaddon`.
- Ziel: Engine `[1, 26, 30]` (= Bedrock 26.3), Script-API `@minecraft/server` **2.8.0**.

| Script-Datei | Aufgabe |
|---|---|
| `main.js` | Startpunkt: registriert Befehle, startet die Module |
| `config.js` | Admin-Einstellungen (in der Welt gespeichert) und Anzeige-Wahl pro Spieler |
| `weapons.js` | Waffe in der Hand → Angriffe pro Sekunde, Java-/Bedrock-Schaden |
| `cooldown.js` | Abklingzeit: Schwung, Hotbar-Wechsel, Aufladung eines Treffers, Angriffsanzeige |
| `damage.js` | Schaden jedes Nahkampftreffers: Aufladung, Java-Schaden, Krits |
| `sweep.js` | Schwungangriff mit Schwertern |
| `shield.js` | Schild-Modi: Rechtsklick-Blocken, Schleichen-Blocken aufheben |
| `commands.js` | `/jp:`-Befehle |
| `data.js` | generiert – nicht von Hand bearbeiten |

## Automatische Tests (echter Bedrock-Server)

Die GameTests in `tests/` laufen mit [bds-runner](https://github.com/bedrock-core/bds-runner) auf einem echten Bedrock Dedicated Server **1.26.30.5** (= Bedrock 26.3). Das Test-Pack `tests/gametest_pack` wird nie mit dem Add-on ausgeliefert.

```bash
cd tests
npm install        # einmalig
npm test           # baut das Add-on, lädt den Server und führt alle Tests aus
```

Wenn der Server-Download blockiert ist: die Linux-Server-ZIP von Hand laden und `python3 tests/tools/install_server.py <zip>` ausführen.
