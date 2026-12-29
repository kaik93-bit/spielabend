// Hier könnt ihr eigene Wörter ergänzen, auch Insider aus eurer Gruppe.
export const DRAW_WORDS = `Achterbahn, Adler, Ampel, Ananas, Angel, Anker, Astronaut, Badewanne, Banane, Baumhaus, Bett, Biene, Blitz, Brille,
Briefkasten, Brücke, Burg, Clown, Computer, Dachboden, Delfin, Drache, Dusche, Einhorn, Eisbär, Eiskugel, Elefant, Fahrrad, Fallschirm, Feuerwehr,
Fernseher, Flaschenpost, Fledermaus, Flugzeug, Frosch, Fußball, Gabel, Geist, Gespenst, Gewitter, Giraffe, Gitarre, Hai, Hamburger, Handschuh, Handy, Hängematte,
Hexe, Hubschrauber, Igel, Insel, Kaktus, Kamel, Kamera, Karotte, Kerze, Kinderwagen, Kino, Klavier, Knochen, Koffer, Kopfhörer, Krake, Krokodil,
Krone, Kuh, Kürbis, Lagerfeuer, Leiter, Leuchtturm, Löwe, Lupe, Luftballon, Mammut, Meerjungfrau, Mikrofon, Mond, Motorrad, Mülleimer, Mumie,
Nashorn, Ninja, Oktopus, Palme, Papagei, Pfannkuchen, Pilz, Pinguin, Pirat, Pizza, Polizist, Popcorn, Pyramide, Rakete, Regenbogen, Regenschirm,
Rentier, Riesenrad, Ritter, Roboter, Rollschuh, Rutsche, Sandburg, Säge, Schatzkarte, Schaukel, Schere, Schildkröte, Schlange, Schlüssel, Schmetterling,
Schneemann, Schnecke, Schokolade, Schwert, Seestern, Sofa, Sonnenblume, Sonnenbrille, Spiegelei, Spinne, Staubsauger, Surfbrett, Taschenlampe,
Tannenbaum, Teekanne, Toaster, Toilette, Totenkopf, Trampolin, Traktor, U-Boot, Uhr, Vampir, Vogelscheuche, Vulkan, Waage, Waschmaschine, Wasserfall,
Weltkugel, Windmühle, Wolkenkratzer, Zahnbürste, Zauberer, Zebra, Zelt, Zombie, Zug, Zwerg`.split(',').map(w => w.trim());

const list = s => s.split(',').map(w => w.trim());
export const SPY_WORDS = {
  Tiere: list('Pinguin, Giraffe, Hai, Igel, Fledermaus, Känguru, Schildkröte, Papagei, Wolf, Biene'),
  Essen: list('Pizza, Döner, Sushi, Pommes, Lasagne, Pfannkuchen, Currywurst, Popcorn, Eiscreme, Brezel'),
  Orte: list('Flughafen, Schwimmbad, Kino, Krankenhaus, Bäckerei, Campingplatz, Zoo, Friedhof, Fitnessstudio, Bibliothek'),
  Berufe: list('Pilot, Zahnarzt, Feuerwehrmann, Friseur, Detektiv, Koch, Lehrer, Gärtner, Richter, Taxifahrer'),
  Zuhause: list('Kühlschrank, Badewanne, Staubsauger, Spiegel, Kissen, Toaster, Wecker, Teppich, Fernbedienung, Zahnbürste'),
  Freizeit: list('Angeln, Bowling, Karaoke, Tauchen, Schach, Klettern, Camping, Skifahren, Tanzen, Fotografieren'),
  Internet: list('Passwort, Discord, Livestream, Meme, Selfie, Podcast, WLAN, Emoji, Suchmaschine, Videoanruf'),
  Fantasie: list('Drache, Vampir, Einhorn, Zombie, Zauberstab, Meerjungfrau, Werwolf, Geist, Schatzkarte, Zeitmaschine'),
};
