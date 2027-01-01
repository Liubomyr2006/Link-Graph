# <img src="static/mark.svg" width="32" height="32" alt=""> Link Graph Desktop

[English](README.md) · [Українська](README.uk.md) · **Deutsch** · [Français](README.fr.md)

[Projektwebsite](https://liubomyr2006.github.io/Link-Graph/de.html) · [Release v0.3.0](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v0.3.0) · [Aus dem Quellcode starten](#aus-dem-quellcode-starten)

**Version 0.4.1 ist als Quellcode verfügbar.** Unter **Ermittlung** können Sie Dokumente prüfen, Profile abgleichen, Zahlungen verfolgen, Beteiligungen berechnen und das Protokoll einsehen. [Anleitung und Beispiele auf Englisch](docs/INVESTIGATION.md). Die Windows-Downloads unten enthalten Version 0.3.0. Sichern Sie vor dem Wechsel die Datenbank.

Mit Link Graph halten Sie während einer Recherche fest, wie Personen, Dokumente und andere Objekte zusammenhängen. Verknüpfen Sie etwa ein Profil mit einem Repository oder hängen Sie ein Dokument an die darin erwähnte Domain an. Ist eine Verbindung noch unbestätigt, wählen Sie *Possible*. Im Graphen erscheint dann eine gestrichelte Linie.

Jeder Fall hat einen eigenen Graphen, eigene Anhänge und einen eigenen Versionsverlauf. Link Graph speichert diese Daten lokal in einer SQLite-Datenbank. Sie können offline und ohne Konto arbeiten.

![Der Beispielfall Aurora mit der Graphanalyse auf der rechten Seite](docs/images/aurora-en.png)

## Windows 10 und 11 (x64)

Laden Sie das [Installationsprogramm](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/LinkGraph-0.3.0-Setup-x64.exe) herunter und führen Sie es aus. Für die [portable Version](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/LinkGraph-0.3.0-Portable-x64.zip) entpacken Sie das gesamte Archiv und starten `LinkGraph\LinkGraph.exe`. Der Ordner `_internal` muss im selben Verzeichnis wie die EXE-Datei bleiben.

Beide Versionen enthalten Python. Falls sich kein Fenster öffnet, prüfen Sie, ob die [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) installiert ist. Das Startprotokoll finden Sie unter `%LOCALAPPDATA%\LinkGraph\startup.log`.

Beide Downloads der Version 0.3.0 sind **nicht digital signiert**. Öffnen Sie PowerShell im Downloadordner und vergleichen Sie den jeweiligen Hashwert mit dem Eintrag in [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/SHA256SUMS.txt).

```powershell
Get-FileHash .\LinkGraph-0.3.0-* -Algorithm SHA256
```

Führen Sie die Datei bei einer Abweichung nicht aus. Ein übereinstimmender Hashwert bestätigt die Integrität der Datei, gibt aber keinen Aufschluss über die Identität des Herausgebers.

## Den Beispielfall öffnen

Beim ersten Start ist die Oberfläche auf Ukrainisch eingestellt. Wählen Sie oben rechts **English**. Die folgenden Anleitungen verwenden die englischen Menübezeichnungen. Klicken Sie auf der Startseite auf **Open example**. Dadurch entsteht ein eigener Fall namens `Aurora / 01` mit fiktiven Daten.

Zwischen `Mira` und `aurora.example` verläuft keine direkte Linie. Wählen Sie in **Graph analysis** diese beiden Knoten aus und klicken Sie auf **Common neighbors**. Das Projekt `Aurora` und das Repository `Index` werden hervorgehoben.

Wählen Sie nun `Notes` und `Index` und klicken Sie auf **Shortest path**. Der kürzeste Pfad verläuft über `Notes → Studio → Mira → Index`. Die Suche folgt den Verbindungen in beide Richtungen, unabhängig von der Pfeilrichtung.

## Profile und Hypothesen

Öffnen Sie unter **Profiles** das Profil von `Mira`. Dort finden Sie ihre Aliasnamen, Kontakte, Organisationen, Orte, Dokumente und Quellen. Über **Edit** können Sie ein Foto hinzufügen. Ein Klick auf ein Ereignis führt zur entsprechenden Stelle auf der Zeitleiste.

![Miras Profil im Beispielfall](docs/images/profiles-en.png)

Öffnen Sie unter **Hypotheses** die Liste der Belege. Verknüpfen Sie einen Befund mit einem Knoten, einem Anhang oder einem Ereignis. Geben Sie an, ob er die Hypothese stützt, ihr widerspricht oder noch geprüft werden muss. Den Status der Hypothese legen Sie selbst fest. Löschen Sie ein verknüpftes Ereignis oder einen verknüpften Knoten, wird der Befund erneut zur Prüfung vorgemerkt.

![Belege zu einer Hypothese](docs/images/hypotheses-en.png)

## Analyse zu einem bestimmten Zeitpunkt

Öffnen Sie **Graph analysis** über die Zeitleiste, um den ausgewählten Zeitpunkt zu untersuchen. Alternativ können Sie Datum und Uhrzeit in UTC eingeben oder **All links** wählen. Der Zeitfilter bestimmt, welche Verbindungen in die Analyse einfließen. Alle Knoten bleiben sichtbar.

![Zentrale Knoten und Gruppen im Fall Aurora](docs/images/network-en.png)

PageRank hebt Knoten hervor, die mit anderen wichtigen Knoten verbunden sind. Die Farben zeigen die vom Algorithmus ermittelten Gruppen. **Connectors** listet Knoten auf, die mehrere Gruppen verbinden, sowie Artikulationspunkte. **Cycles** zeigt eine Zyklenbasis des ungerichteten Graphen. Wählen Sie für die Pfadsuche zwei Knoten und eine maximale Pfadlänge von 1 bis 12 Verbindungen. Die Ergebnisse enthalten jeweils bis zu 30 einfache Pfade. Auf Wunsch berücksichtigt die Suche die Pfeilrichtung.

## Zeitleiste und Karte

Öffnen Sie im Beispielfall **Timeline** und ziehen Sie den Regler auf den 2. April. Die Verbindung zwischen `Mira` und `Studio` verschwindet. Am 5. April ist sie wieder sichtbar. Starten Sie die Wiedergabe, um alle sechs Ereignisse der Reihe nach zu sehen.

![Der Graph zum Zeitpunkt des letzten Ereignisses in Berlin](docs/images/timeline-en.png)

Verbinden Sie in einem eigenen Fall zuerst die Knoten. Klicken Sie auf **New event**, geben Sie Datum und Uhrzeit in UTC ein und wählen Sie die Beteiligten aus. Markieren Sie die Verbindungen, die zu diesem Zeitpunkt begannen oder endeten. Verbindungen ohne Ereignisse bleiben sichtbar. Der Versionsverlauf erfasst die Speicherzeitpunkte separat.

Klicken Sie unter **Map** auf einen Ort oder wählen Sie eine Stadt aus den Vorschlägen. Sie können auch genaue Koordinaten eingeben. Die Route verbindet die Orte in zeitlicher Reihenfolge. Die Gesamtlänge ergibt sich aus der Summe der Luftlinien zwischen aufeinanderfolgenden Punkten. Ereignisse ohne Koordinaten bleiben auf der Zeitleiste.

![Sechs Stationen von Bonn bis Berlin auf der Offlinekarte](docs/images/map-en.png)

## Einen Fall schützen

Wählen Sie beim Anlegen eines Falls oder im geöffneten Fall **Encrypt case**. Verwenden Sie mindestens 10 Zeichen. **Vergessene Passwörter lassen sich nicht wiederherstellen.** Klicken Sie auf **Lock**, wenn Sie den Arbeitsplatz verlassen. Nach 15 Minuten Inaktivität sperrt sich das Fenster automatisch.

Das Fallpasswort schützt den Namen, den Graphen, die Profile, Hypothesen, Kommentare, früheren Versionen und Anhänge. Klicken Sie zum Ändern auf das Schildsymbol und geben Sie das bisherige und das neue Passwort ein. Andere Sitzungen verlieren den Zugriff. Für ältere Kopien gelten weiterhin die ursprünglichen Passwörter.

`Ctrl+L` sperrt das Fenster. Zum Entsperren eines geschützten Falls geben Sie das Fallpasswort ein. Auf der Startseite oder bei einem unverschlüsselten Fall legen Sie beim ersten Sperren ein temporäres Passwort fest. Es gilt nur für dieses Fenster bis zum nächsten Programmstart. Die Daten auf dem Datenträger bleiben unverschlüsselt. Im Browser kann das Tastenkürzel die Adressleiste aktivieren.

## Eigene Typen

Öffnen Sie **Custom types → New type** und wählen Sie einen Knoten oder eine Verbindung. Vergeben Sie einen Namen, ein Symbol und eine Farbe. Tragen Sie pro Zeile eine Eigenschaft ein. Ein Bahnhof kann beispielsweise ein Bahnhofskürzel haben, eine Zugverbindung eine Zugnummer. Wählen Sie beim Bearbeiten eines Knotens oder einer Verbindung den neuen Typ, um die Felder auszufüllen. Die Definitionen gelten jeweils für einen Fall.

## Einen eigenen Fall anlegen

Klicken Sie auf **New case**. Fügen Sie Knoten von Hand hinzu oder geben Sie links im Suchfeld einen GitHub-Benutzernamen, eine E-Mail-Adresse oder eine Domain ein. Klicken Sie auf **Connect** und wählen Sie zwei Knoten aus, um sie zu verbinden. Für jeden Knoten können Sie eine Quelle, Notizen und eine eigene Einschätzung der Zuverlässigkeit hinterlegen.

Erwähnt ein Dokument mehrere Personen, wählen Sie deren Knoten bei gedrückter Umschalttaste (`Shift`) aus und klicken Sie auf **Add evidence**. Sie brauchen die Datei nur einmal hochzuladen. Später können Sie den SHA-256-Hash prüfen und Dateien in den Formaten PNG, JPEG, GIF und PDF direkt in der Anwendung ansehen.

**Compare cases** vergleicht Knoten nach Typ und Bezeichnung. `Mira` und `mira` gelten als Treffer, wenn beide Profile sind. Ein Benutzername und ein Profil mit derselben Schreibweise bleiben getrennte Einträge.

<details>
<summary>Tastenkürzel, automatisches Speichern und Versionsverlauf</summary>

| Tasten | Aktion |
| --- | --- |
| `Ctrl+L` | Fenster sperren |
| `Ctrl+S` | Speichern |
| `Ctrl+Z`, `Ctrl+Y` | Rückgängig machen oder wiederholen |
| `F` | Graphen an die Fenstergröße anpassen |
| `+`, `-` | Vergrößern oder verkleinern |
| `Delete`, `Backspace` | Auswahl löschen |
| `Esc` | Verbindungsmodus beenden und Auswahl aufheben |

Link Graph speichert automatisch 1,25 Sekunden nach der letzten Änderung. Auch wenn diese Funktion deaktiviert ist, speichert das Programm vor einem Export, dem Anhängen einer Datei oder dem Wechsel zu einem anderen Fall.

Bei einem Konflikt zwischen zwei Änderungen laden Sie vor dem Neuladen die JSON-Datei zur Wiederherstellung herunter. Um zu einem früheren Stand zurückzukehren, öffnen Sie **Revision history** und klicken Sie auf **Restore**. Dadurch entsteht eine neue Version. Alle bisherigen Versionen bleiben erhalten.

</details>

## Auf einen anderen Rechner umziehen

Die installierte und die portable Version nutzen dieselbe Datenbank. Wenn Sie nur den Ordner der portablen Version kopieren, bleiben Ihre Fälle auf dem alten Rechner.

Für einen einzelnen Fall wählen Sie **Export → Encrypted case (.lgcase)** und legen ein eigenes Archivpasswort fest. Die Datei enthält den aktuellen Stand einschließlich Profilen, Hypothesen und aktiven Anhängen. Klicken Sie auf dem anderen Rechner auf **Import**. Für die Kopie beginnt ein neuer Versionsverlauf. Sie ist mit dem Archivpasswort geschützt.

**ZIP- und JSON-Exporte sind unverschlüsselt.** ZIP enthält die Anhänge. JSON enthält Profilbilder, jedoch keine Inhalte separat angehängter Dateien. Beim Import beider Formate entstehen ungeschützte Fälle.

Für eine vollständige Sicherung wählen Sie **Back up database → Encrypt entire database backup**. Die Datei mit der Endung `.lgbackup` enthält alle Fälle, Versionen, Anhänge und Einstellungen. Wählen Sie **Unpack .lgbackup**, geben Sie das Archivpasswort ein und speichern Sie die wiederhergestellte SQLite-Datei separat. Die einzelnen Fallpasswörter gelten weiterhin. Die aktive Datenbank bleibt unverändert. Für beide verschlüsselten Formate gilt eine Größenbegrenzung von 256 MiB.

<details>
<summary>Speicherort und Wiederherstellung der Datenbank</summary>

Unter Windows liegt die Datenbank standardmäßig unter `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3`, unter Linux und macOS unter `~/.local/share/LinkGraph/linkgraph-v2.sqlite3`. Mit `LINK_GRAPH_HOME` können Sie ein anderes Verzeichnis festlegen.

Wenn Fälle vorhanden sind, legt Link Graph beim ersten Start des Tages eine Kopie im Ordner `backups` an. Die letzten sieben täglichen Sicherungen und alle manuellen Sicherungen bleiben erhalten. Das Löschen eines Falls wirkt sich nicht auf frühere Sicherungen aus.

Schließen Sie zur Wiederherstellung Link Graph und verschieben Sie die aktuelle Datenbank an einen sicheren Ort. Kopieren Sie die Sicherung unter dem Namen `linkgraph-v2.sqlite3` in das Datenverzeichnis.

</details>

## Berichte und Größenbeschränkungen

Klicken Sie auf das Stiftsymbol neben dem Fallnamen, um eine Beschreibung und Ihre Schlussfolgerungen zu ergänzen. Überschriften und Statusangaben in PDF, DOCX, HTML und CSV folgen der Sprache der Oberfläche. Ihre Eingaben bleiben unverändert. Wählen Sie CSV für eine Tabellenkalkulation, PNG für ein Bild oder GraphML zur Weiterbearbeitung in einem anderen Grapheditor.

Wählen Sie im Exportfenster **Hide personal data**, um nur nummerierte Knoten und deren Verbindungen zu übernehmen. Prüfen Sie vor der Weitergabe, ob sich der Fall bereits anhand der Struktur des Graphen erkennen lässt.

Ein Fall kann bis zu 10.000 Knoten, 30.000 Verbindungen, 10.000 Ereignisse und 200 eigene Typen enthalten. Pro Anhang oder JSON-Dokument sind bis zu 25 MiB zulässig. Beim ZIP-Import dürfen die entpackten Daten insgesamt 256 MiB nicht überschreiten.

## Daten aus Version 1.0 übernehmen

Schließen Sie die alte Anwendung und kopieren Sie den gesamten Arbeitsbereich einschließlich `cases`, `evidence`, `project.json` und `link_graph.db`. Öffnen Sie PowerShell im Ordner der neuen `LinkGraph.exe` und geben Sie den Pfad zur Kopie an.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

Der Import übernimmt Kommentare und Dateien, auf die Knoten verweisen. Aus `project.json` entsteht ein eigener Fall. Wenn Sie den Befehl mit demselben Pfad erneut ausführen, überspringt Link Graph bereits importierte Fälle.

In Version 1.0 konnten gleichnamige Dateien aus verschiedenen Fällen einander überschreiben. Prüfen Sie nach dem Import die Anhänge und das Protokoll unter `%LOCALAPPDATA%\LinkGraph\migration.log`.

## Netzwerkzugriffe

Suchanfragen nach Benutzernamen und E-Mail-Adressen gehen an GitHub. Bei Bedarf können Sie `GITHUB_TOKEN` setzen. Domainabfragen laufen über DNS. Wenn Sie Metadaten einer Webseite abrufen, kontaktiert Link Graph die angegebene Website.

Die Karte lädt Grenzen und Städtenamen aus [lokalen Dateien](static/atlas/LICENSES.txt). Prüfen Sie vor der Weitergabe eines Falls die Anhänge und Kommentare. [Datenschutzerklärung](PRIVACY.md)

## Aus dem Quellcode starten

[![Tests](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml)
[![Windows Desktop](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml)

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
```

Unter Windows mit Python 3.12 x64 starten Sie die Desktopanwendung mit `Start.cmd` oder die Browserversion mit `.\start.ps1 -Browser`. Das Skript installiert die Abhängigkeiten.

Unter Linux und macOS können Sie die Browserversion mit Python 3.12, 3.13 oder 3.14 starten.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Öffnen Sie [127.0.0.1:8000](http://127.0.0.1:8000) im Browser. Der Server verfügt über keine zentrale Anmeldung. Binden Sie ihn ausschließlich an die Loopback-Adresse.

[Tests und Builds](CONTRIBUTING.md) · [Architektur](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Änderungsprotokoll](CHANGELOG.md) · [Sicherheit](SECURITY.md) · [MIT](LICENSE)

## Richtlinien zur Codesignatur

Der Autor von Link Graph, [Liubomyr2006](https://github.com/Liubomyr2006), prüft externe Beiträge und genehmigt jede Signaturanfrage manuell. Das Projekt setzt für GitHub und SignPath eine Mehrfaktor-Authentifizierung voraus. Das [Signaturverfahren](docs/SIGNING.md) gilt ausschließlich für das mit GitHub Actions erstellte Windows-Installationsprogramm.

Link Graph hat bei der SignPath Foundation einen Antrag gestellt. Die Version 2.0.0 und die regulären Builds der Version 0.3.0 sind unsigniert. Nach einer Genehmigung erhalten signierte Veröffentlichungen den folgenden Hinweis.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
