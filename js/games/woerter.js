// Wörter für den Montagsmaler, nach Themen. Hier könnt ihr eigene ergänzen, auch Insider aus eurer Gruppe: mit Komma trennen, höchstens 24 Zeichen.
const list = s => s.split(',').map(w => w.trim());
export const DRAW_WORDS = [
  // Grundstock
  `Achterbahn, Adler, Affe, Akkordeon, Ameise, Ampel, Ananas, Angel, Anker, Apfel, Aquarium, Astronaut, Auge, Axt, Badewanne, Bagger,
  Ballerina, Banane, Bart, Batterie, Baumhaus, Besen, Bett, Biber, Biene, Bikini, Birne, Blitz, Bleistift, Blumentopf, Bogen,
  Boxhandschuh, Brezel, Brille, Briefkasten, Brücke, Brunnen, Buch, Bügeleisen, Burg, Bus, Cowboy, Clown, Computer, Dartscheibe, Delfin,
  Diamant, Dinosaurier, Donut, Drache, Dudelsack, Dusche, Ei, Eichhörnchen, Eimer, Einhorn, Eisbär, Eiskugel, Eiswürfel, Elefant, Engel,
  Erdbeere, Eule, Fackel, Fahne, Fahrrad, Fallschirm, Faultier, Feder, Fernglas, Fernseher, Feuerlöscher, Feuerwehr, Feuerwerk, Fisch,
  Flamingo, Flaschenpost, Fledermaus, Fliege, Flugzeug, Flöte, Föhn, Frosch, Fuchs, Fußball, Gabel, Gartenzwerg, Geist, Geschenk,
  Gewitter, Gießkanne, Giraffe, Gitarre, Glocke, Glühbirne, Gorilla, Grabstein, Gurke, Hahn, Hai, Hamburger, Hammer, Handy, Hängematte,
  Harfe, Hase, Helm, Herz, Hexe, Hubschrauber, Hufeisen, Hund, Hundehütte, Igel, Iglu, Insel, Jojo, Käfig, Kaktus, Kamel, Kamera, Kamin,
  Kamm, Känguru, Kanone, Karotte, Karussell, Käse, Katze, Kerze, Kette, Kinderwagen, Kino, Kirche, Kirsche, Klavier, Kleeblatt, Knochen,
  Koala, Koffer, Kompass, König, Kopfhörer, Krankenwagen, Krawatte, Krokodil, Krone, Kuchen, Kuckucksuhr, Kuh, Kürbis, Lagerfeuer, Lama,
  Lasso, Lastwagen, Leiter, Leuchtturm, Libelle, Lippenstift, Löffel, Löwe, Lupe, Luftballon, Lutscher, Magnet, Mammut, Marienkäfer,
  Maulwurf, Maus, Medaille, Meerjungfrau, Melone, Messer, Mikrofon, Mikroskop, Mond, Motorrad, Mülleimer, Mumie, Muschel, Nagel, Nase,
  Nashorn, Nest, Ninja, Oktopus, Ohrring, Orgel, Paket, Palme, Pandabär, Papagei, Pfannkuchen, Pfau, Pfeife, Pferd, Pilz, Pinguin, Pinsel,
  Pirat, Pizza, Polizist, Pommes, Popcorn, Portemonnaie, Puzzle, Pyramide, Qualle, Rabe, Rakete, Rasenmäher, Regenbogen, Regenschirm,
  Reißverschluss, Rentier, Riesenrad, Ritter, Roboter, Rollschuh, Rollstuhl, Rose, Rucksack, Rutsche, Säge, Sandburg, Sanduhr, Saxofon,
  Schaf, Schatzkarte, Schaukel, Schaufel, Schere, Schiedsrichter, Schildkröte, Schlange, Schlauchboot, Schlitten, Schlüssel,
  Schmetterling, Schnecke, Schneemann, Schokolade, Schornsteinfeger, Schraube, Schubkarre, Schwan, Schwein, Schwert, Seepferdchen,
  Seestern, Segelboot, Seife, Skateboard, Ski, Skorpion, Socke, Sofa, Sombrero, Sonnenblume, Spiegelei, Spinne, Sprungbrett, Staubsauger,
  Stern, Stethoskop, Stiefel, Stinktier, Storch, Strand, Straßenbahn, Stuhl, Surfbrett, Tannenbaum, Taschenlampe, Tasse, Taucher,
  Teekanne, Teleskop, Teppich, Thermometer, Tiger, Tisch, Toaster, Toilette, Tomate, Totenkopf, Trampolin, Traktor, Treppe, Trommel,
  Trompete, Tunnel, Tür, U-Boot, Ufo, Vampir, Ventilator, Vogelscheuche, Vulkan, Waage, Wal, Walross, Waschmaschine, Wasserfall,
  Wasserhahn, Weintraube, Weltkugel, Windmühle, Wolke, Wolkenkratzer, Würfel, Wurm, Zahn, Zahnbürste, Zange, Zauberer, Zaun, Zebra, Zelt,
  Zirkus, Zitrone, Zombie, Zug, Zwerg, Zwiebel`,
  // Tiere
  `Alligator, Alpaka, Amsel, Antilope, Auster, Axolotl, Bartagame, Bison, Blauwal, Bulldogge, Büffel, Chamäleon, Chihuahua, Chinchilla,
  Clownfisch, Dachs, Dackel, Dalmatiner, Dromedar, Eidechse, Elch, Elster, Ente, Esel, Fasan, Frettchen, Garnele, Gans, Gazelle, Gecko,
  Gepard, Geier, Glühwürmchen, Goldfisch, Gottesanbeterin, Grille, Gürteltier, Habicht, Hamster, Hammerhai, Heuschrecke, Hirsch,
  Hirschkäfer, Huhn, Hummel, Hummer, Hyäne, Jaguar, Kakadu, Kanarienvogel, Kaninchen, Kaulquappe, Kiwi, Klapperschlange, Kolibri, Krabbe,
  Krähe, Kranich, Kugelfisch, Küken, Leguan, Leopard, Luchs, Makrele, Manta, Marder, Meerschweinchen, Mistkäfer, Möwe, Mücke, Murmeltier,
  Nilpferd, Orang-Utan, Orca, Otter, Panther, Pavian, Pelikan, Piranha, Pony, Pudel, Puma, Ratte, Raupe, Regenwurm, Reh, Robbe, Rochen,
  Salamander, Schimpanse, Schnabeltier, Schwalbe, Schwertfisch, Seeigel, Seelöwe, Siebenschläfer, Specht, Spatz, Stachelschwein, Strauß,
  Taube, Tausendfüßler, Thunfisch, Tintenfisch, Truthahn, Tukan, Uhu, Vogelspinne, Warzenschwein, Waschbär, Wellensittich, Wespe, Widder,
  Wiesel, Wildschwein, Wolf, Ziege`,
  // Tierisches
  `Affenkäfig, Ameisenhaufen, Bienenstock, Elefantenrüssel, Fell, Fischgräte, Flosse, Geweih, Hundeleine, Katzenklo, Kokon, Kratzbaum,
  Kralle, Kuhfladen, Maulkorb, Mausefalle, Pfote, Spinnennetz, Stall, Stoßzahn, Vogelhaus, Vogelkäfig`,
  // Essen
  `Aubergine, Apfelkuchen, Apfelstrudel, Artischocke, Auflauf, Avocado, Baguette, Bockwurst, Bonbon, Bratwurst, Brokkoli, Brot, Brötchen,
  Butter, Chilischote, Cocktailkirsche, Cornflakes, Croissant, Cupcake, Currywurst, Döner, Eintopf, Eis am Stiel, Eisbecher, Erbse,
  Erdnuss, Feige, Fischstäbchen, Fleischwurst, Fondue, Frikadelle, Glückskeks, Granatapfel, Grillspieß, Gummibärchen, Hähnchenkeule,
  Haselnuss, Heidelbeere, Himbeere, Honig, Hotdog, Ingwer, Joghurt, Kaiserschmarrn, Kartoffel, Kartoffelbrei, Kastanie, Kaugummi, Keks,
  Ketchup, Klöße, Knoblauch, Kohlrabi, Kokosnuss, Kopfsalat, Kroketten, Lakritz, Lasagne, Lauch, Lebkuchen, Linsensuppe, Mais, Maiskolben,
  Mandarine, Mango, Marmelade, Marshmallow, Muffin, Müsli, Nudeln, Olive, Orange, Paprika, Passionsfrucht, Petersilie, Pfeffer, Pfirsich,
  Pflaume, Pudding, Radieschen, Ravioli, Reis, Rollmops, Rosine, Rote Bete, Rührei, Sahne, Salami, Salat, Salzstange, Sandwich,
  Schaschlik, Schinken, Schnitzel, Senf, Sellerie, Spaghetti, Spargel, Spinat, Steak, Suppe, Sushi, Tiramisu, Toastbrot, Torte, Waffel,
  Walnuss, Wassermelone, Weißwurst, Zimtschnecke, Zuckerstange, Zuckerwatte`,
  // Trinken
  `Bier, Bierkrug, Cocktail, Dosenpfand, Espresso, Glühwein, Kaffee, Kakao, Limonade, Milch, Milchshake, Orangensaft, Sekt, Smoothie,
  Strohhalm, Tee, Teebeutel, Thermoskanne, Trinkflasche, Wasserglas, Weinglas`,
  // Küche
  `Backofen, Bratpfanne, Brotkorb, Brotkasten, Dosenöffner, Eierbecher, Eieruhr, Flaschenöffner, Gefrierfach, Geschirrspüler, Gewürzregal,
  Grill, Herd, Kaffeebohne, Kaffeemaschine, Kochlöffel, Kochmütze, Kochtopf, Korkenzieher, Kühlschrank, Küchenrolle, Küchenwaage,
  Mikrowelle, Mixer, Nudelholz, Nussknacker, Pfeffermühle, Pizzaschneider, Salzstreuer, Schneebesen, Schneidebrett, Schöpfkelle,
  Serviette, Sieb, Spülbecken, Spülmittel, Stäbchen, Teller, Topflappen, Waffeleisen, Wasserkocher, Zitronenpresse`,
  // Zuhause
  `Abfluss, Aschenbecher, Balkon, Bilderrahmen, Blumenvase, Bettdecke, Bücherregal, Couchtisch, Dachboden, Deckenlampe, Doppelbett,
  Duschvorhang, Einkaufskorb, Einkaufstüte, Fensterbank, Fernbedienung, Fliegenklatsche, Fußmatte, Garage, Garderobe, Gardine, Haarspange,
  Haarbürste, Handtuch, Hausschuhe, Haustürschlüssel, Heizung, Hochbett, Hocker, Keller, Kissen, Kleiderbügel, Kleiderschrank, Klingel,
  Klobürste, Klopapier, Kommode, Kerzenständer, Kronleuchter, Lichtschalter, Luftmatratze, Matratze, Nachttisch, Papierkorb, Pömpel,
  Putzeimer, Rauchmelder, Sessel, Schaukelstuhl, Schreibtisch, Schublade, Spiegel, Steckdose, Stehlampe, Tapete, Treppenhaus, Türklinke,
  Türschloss, Wanduhr, Wäscheklammer, Wäschekorb, Wäscheleine, Wäscheständer, Wecker, Wendeltreppe, Wischmopp, Zimmerpflanze`,
  // Bad
  `Badeente, Badehose, Badekappe, Bademantel, Creme, Deo, Lockenwickler, Nagellack, Nagelschere, Parfüm, Pflaster, Pinzette, Rasierer,
  Rasierschaum, Schaumbad, Schwamm, Shampoo, Taschentuch, Waschbecken, Wattestäbchen, Zahnpasta`,
  // Werkzeug
  `Akkuschrauber, Amboss, Arbeitshandschuh, Bohrmaschine, Dübel, Farbeimer, Farbroller, Flaschenzug, Hobel, Klebeband, Klebestift,
  Kettensäge, Kneifzange, Kabeltrommel, Kreissäge, Lineal, Nagelbrett, Pinnwand, Presslufthammer, Reißzwecke, Sägeblatt,
  Schraubenschlüssel, Schraubenzieher, Schweißbrille, Seil, Sekundenkleber, Spitzhacke, Spaten, Taschenmesser, Vorhängeschloss,
  Wasserwaage, Werkzeugkasten, Zollstock`,
  // Garten
  `Apfelbaum, Ast, Baum, Baumstamm, Blatt, Blume, Blumenstrauß, Blumenwiese, Bonsai, Distel, Efeu, Eichel, Eiche, Farn, Gänseblümchen,
  Gartenschlauch, Gartenstuhl, Gewächshaus, Gras, Harke, Hecke, Heugabel, Heuballen, Komposthaufen, Laubbläser, Laubhaufen, Lavendel,
  Liegestuhl, Löwenzahn, Maiglöckchen, Moos, Mohnblume, Orchidee, Planschbecken, Pusteblume, Rasensprenger, Sandkasten, Schilf, Seerose,
  Sonnenschirm, Strohballen, Tannenzapfen, Teich, Tulpe, Unkraut, Veilchen, Wurzel`,
  // Natur
  `Abgrund, Bach, Berg, Dschungel, Dürre, Düne, Ebbe, Echo, Eisberg, Eiszapfen, Erdbeben, Fata Morgana, Felsen, Fluss, Fossil, Geysir,
  Gipfel, Gletscher, Hagel, Höhle, Horizont, Hurrikan, Korallenriff, Krater, Küste, Lawine, Lava, Meer, Mondfinsternis, Nebel, Nordpol,
  Oase, Ozean, Pfütze, Polarlicht, Quelle, Regen, Regentropfen, Savanne, Schatten, Schlucht, Schnee, Schneeflocke, Schneesturm, See,
  Sonne, Sonnenaufgang, Sonnenfinsternis, Stein, Sturm, Sumpf, Tal, Tornado, Treibsand, Tropfsteinhöhle, Überschwemmung, Urwald, Wald,
  Welle, Wind, Wüste`,
  // Weltall
  `Alien, Asteroid, Galaxie, Komet, Mars, Milchstraße, Mondlandung, Planet, Raumanzug, Raumschiff, Raumstation, Satellit, Saturn, Schwarzes
  Loch, Sonnensystem, Sternbild, Sternschnuppe, Zeitmaschine`,
  // Fahrzeuge
  `Abschleppwagen, Anhänger, Auto, Autoreifen, Betonmischer, Blaulicht, Bobby-Car, Cabrio, Dampflok, Dampfwalze, Draisine, Dreirad, Einrad,
  E-Scooter, Fähre, Floß, Formel-1-Wagen, Frachtschiff, Gabelstapler, Geisterfahrer, Geländewagen, Gondel, Heißluftballon, Jetski, Kajak,
  Kanu, Kran, Kreuzfahrtschiff, Kutsche, Lenkrad, Limousine, Luftschiff, Mähdrescher, Mofa, Mondfahrzeug, Motorroller, Müllwagen,
  Nummernschild, Oldtimer, Paddel, Panzer, Piratenschiff, Polizeiauto, Propeller, Quad, Ruderboot, Sattel, Schlepplift, Schneepflug,
  Schulbus, Seilbahn, Seifenkiste, Sessellift, Stau, Taxi, Tandem, Tretboot, Wohnmobil, Wohnwagen, Zapfsäule, Zeppelin`,
  // Orte
  `Aussichtsturm, Autobahn, Autowaschanlage, Bäckerei, Bahnhof, Baustelle, Bauernhof, Bergwerk, Bibliothek, Biergarten, Bowlingbahn,
  Brauerei, Bushaltestelle, Campingplatz, Dorf, Eisdiele, Fabrik, Fahrstuhl, Flughafen, Freibad, Freizeitpark, Friedhof, Friseursalon,
  Fußballstadion, Gefängnis, Geisterbahn, Gericht, Hafen, Hochhaus, Hotel, Imbissbude, Irrgarten, Jahrmarkt, Kasino, Kindergarten, Kiosk,
  Klassenzimmer, Kloster, Krankenhaus, Kreisverkehr, Kuhstall, Labor, Labyrinth, Marktplatz, Minigolfplatz, Museum, Parkhaus, Parkplatz,
  Polizeiwache, Restaurant, Rolltreppe, Ruine, Sauna, Scheune, Schleuse, Schloss, Schule, Schwimmbad, Spielplatz, Spukhaus, Sternwarte,
  Supermarkt, Tankstelle, Tempel, Theater, Tierheim, Turnhalle, U-Bahn, Warteschlange, Wartezimmer, Wasserrutsche, Wasserturm,
  Weihnachtsmarkt, Weinberg, Werkstatt, Windpark, Zebrastreifen, Zoo`,
  // Wahrzeichen
  `Akropolis, Ägypten, Alpen, Atlantis, Berliner Mauer, Brandenburger Tor, Chinesische Mauer, Eiffelturm, Europa, Freiheitsstatue, Italien,
  Japan, Kolosseum, London, Loch Ness, Niagarafälle, Osterinsel, Paris, Pisa, Rom, Sphinx, Stonehenge, Triumphbogen, Venedig`,
  // Berufe
  `Archäologe, Arzt, Automechaniker, Bäcker, Barkeeper, Bauarbeiter, Bauer, Bergsteiger, Bodybuilder, Bodyguard, Chirurg, Dachdecker,
  Detektiv, Dirigent, Elektriker, Feuerwehrmann, Fischer, Fotograf, Friseur, Gärtner, Geheimagent, Gewichtheber, Holzfäller, Hausmeister,
  Imker, Jäger, Jongleur, Kapitän, Kassierer, Kellner, Klempner, Koch, Lehrer, Magier, Maler, Masseur, Matrose, Model, Müllmann,
  Nachtwächter, Optiker, Papst, Pilot, Politiker, Postbote, Rennfahrer, Rettungsschwimmer, Richter, Rockstar, Sänger, Schneider, Schuster,
  Seiltänzer, Stuntman, Tätowierer, Tierarzt, Töpfer, Torwart, Türsteher, Uhrmacher, Zahnarzt`,
  // Menschen
  `Baby, Braut, Bräutigam, Camper, Dieb, Einsiedler, Fan, Gamer, Geizhals, Glatzkopf, Hippie, Höhlenmensch, Kaiser, Kobold, Linkshänder,
  Menschenmenge, Muskelprotz, Nachbar, Oma, Opa, Prinzessin, Punker, Räuber, Samurai, Schlafwandler, Schulkind, Schwiegermutter,
  Sumoringer, Tourist, Urlauber, Verkäufer, Wikinger, Zwillinge`,
  // Körper
  `Arm, Augenbraue, Bauch, Bauchnabel, Bein, Daumen, Ellenbogen, Faust, Ferse, Fingerabdruck, Finger, Fuß, Gänsehaut, Gebiss, Gehirn,
  Haare, Hand, Kinn, Knie, Kniescheibe, Leber, Lippen, Locken, Lunge, Magen, Milchzahn, Mund, Muskel, Nacken, Ohr, Pickel, Po, Rippe,
  Rücken, Schnurrbart, Skelett, Sommersprossen, Träne, Wimper, Wirbelsäule, Zeh, Zehennagel, Zopf, Zunge`,
  // Kleidung
  `Abendkleid, Anzug, Ärmel, Armbanduhr, Baseballkappe, Bommelmütze, BH, Brautkleid, Dirndl, Flipflops, Gummistiefel, Gürtel, Halskette,
  Handschuh, Handtasche, Hemd, Hose, Hosenträger, Hut, Jacke, Jeans, Kapuze, Kapuzenpulli, Knopf, Kostüm, Lederhose, Loch in der Socke,
  Mantel, Maske, Mütze, Ohrenschützer, Perücke, Pullover, Ring, Rock, Sandalen, Schal, Schlafanzug, Schleier, Schleife, Schnürsenkel,
  Schuh, Schürze, Schwimmflügel, Sonnenbrille, Stöckelschuh, Strumpfhose, T-Shirt, Turnschuh, Umhang, Unterhose, Uniform, Weste, Zylinder`,
  // Technik
  `Akku, Alarmanlage, Anrufbeantworter, Antenne, Beamer, Bildschirm, Blitzableiter, Computermaus, Diskette, Drohne, Drucker, Fließband,
  Gamepad, Kabelsalat, Kassette, Kopierer, Ladekabel, Laptop, Laserpointer, Lautsprecher, Metalldetektor, Overheadprojektor,
  Plattenspieler, Radio, Router, Schreibmaschine, Selfiestick, Smartwatch, Solaranlage, Stecker, Stoppuhr, Strommast, Tablet,
  Taschenrechner, Tastatur, Telefon, Telefonzelle, Überwachungskamera, USB-Stick, Verlängerungskabel, VR-Brille, Walkie-Talkie, Webcam,
  Windrad, Zahnrad`,
  // Schule und Büro
  `Aktenordner, Aktenkoffer, Anspitzer, Besprechung, Blatt Papier, Briefmarke, Briefumschlag, Buntstift, Büroklammer, Federmäppchen,
  Füller, Geodreieck, Globus, Hausaufgaben, Heft, Kalender, Kreide, Kugelschreiber, Landkarte, Locher, Notizbuch, Post, Radiergummi,
  Reagenzglas, Schulranzen, Schultüte, Spickzettel, Stempel, Stundenplan, Tafel, Tintenfass, Visitenkarte, Zeigestock, Zeitung, Zeugnis,
  Zirkel`,
  // Musik
  `Banjo, Blockflöte, Bongo, Cello, Chor, Dirigentenstab, Discokugel, DJ, E-Gitarre, Geige, Gong, Jukebox, Karaoke, Keyboard, Klarinette,
  Kontrabass, Konzert, Mundharmonika, Notenschlüssel, Ohrwurm, Panflöte, Posaune, Rassel, Schallplatte, Schlagzeug, Triangel, Tuba,
  Ukulele, Xylofon`,
  // Sport
  `Abseits, Armdrücken, Aufschlag, Ballett, Barren, Baseballschläger, Basketball, Basketballkorb, Billard, Bobfahren, Bodenturnen, Bowling,
  Boxring, Bungeejumping, Curling, Diskuswerfen, Dreisprung, Eishockey, Eiskunstlauf, Elfmeter, Fechten, Federball, Frisbee, Golfball,
  Golfschläger, Hantel, Handball, Handstand, Heimtrainer, Hochsprung, Hula-Hoop, Hürdenlauf, Inlineskates, Judo, Karate, Kegeln, Klettern,
  Klimmzug, Kopfstand, Kugelstoßen, Kung-Fu, Laufband, Liegestütze, Marathon, Minigolf, Parkour, Pfeil und Bogen, Pferderennen, Pokal,
  Purzelbaum, Reiten, Rote Karte, Rudern, Salto, Schlittschuh, Schnorchel, Seilspringen, Siegertreppchen, Skispringen, Snowboard, Spagat,
  Speerwurf, Springseil, Staffellauf, Stabhochsprung, Surfen, Tauziehen, Tennisschläger, Tischtennis, Torwand, Trikot, Trillerpfeife,
  Volleyball, Wasserball, Wasserski, Yoga, Zielscheibe, Ziellinie`,
  // Spielen
  `Actionfigur, Bauklötze, Brettspiel, Drachen steigen, Hüpfburg, Hüpfkästchen, Joker, Kartenhaus, Kartenspiel, Kasperletheater, Kicker,
  Knete, Kreisel, Kreuzworträtsel, Kuscheltier, Luftgitarre, Luftpumpe, Malbuch, Marionette, Modelleisenbahn, Murmel, Papierflieger,
  Poker, Puppe, Puppenhaus, Roulette, Sackhüpfen, Schach, Schachbrett, Schaukelpferd, Schatzsuche, Schneeball, Schneeballschlacht,
  Schnitzeljagd, Seifenblase, Spielautomat, Spielkarte, Steckenpferd, Teddybär, Topfschlagen, Versteckspiel, Wasserbombe, Wasserpistole,
  Wippe, Zauberwürfel, Zinnsoldat`,
  // Gaming und Internet
  `Achtung Spoiler, Avatar, Chatverlauf, Cheater, Controller, Daumen hoch, Emoji, Endboss, Extraleben, Gamingstuhl, Hacker, Hashtag,
  Headset, Highscore, Influencer, Ladebalken, Lebensbalken, Levelaufstieg, Livestream, Loot, Meme, Passwort, Pixel, Podcast, QR-Code,
  Respawn, Screenshot, Selfie, Shitstorm, Sprachnachricht, Videoanruf, Virus, WLAN`,
  // Fantasie
  `Alchemist, Basilisk, Dämon, Dschinn, Drachenei, Drachentöter, Elfe, Fee, Feuerball, Fliegender Teppich, Frankensteins Monster, Gargoyle,
  Geisterschiff, Glaskugel, Gral, Hexenhaus, Hexenkessel, Kraken, Medusa, Minotaurus, Monster, Ork, Osterhase, Pegasus, Phönix, Riese,
  Ritterrüstung, Sandmann, Schatz, Schatztruhe, Schutzengel, Sensenmann, Superheld, Teufel, Troll, Unsichtbarkeit, Voodoopuppe, Werwolf,
  Wunderlampe, Yeti, Zahnfee, Zauberstab, Zaubertrank, Zentaur, Zyklop`,
  // Märchen und Geschichten
  `Aladin, Aschenputtel, Dornröschen, Dracula, Froschkönig, Frau Holle, Goldesel, Gestiefelter Kater, Lebkuchenhaus, Pinocchio, Rapunzel,
  Robin Hood, Robinson Crusoe, Rotkäppchen, Rumpelstilzchen, Schneewittchen, Sterntaler, Trojanisches Pferd`,
  // Geschichte
  `Dinosaurierknochen, Gladiator, Guillotine, Hieroglyphen, Katapult, Kleopatra, Mittelalter, Morgenstern, Pharao, Pranger, Steinzeit,
  Streitaxt, Titanic, Zugbrücke`,
  // Feste
  `Adventskalender, Adventskranz, Christkind, Cocktailparty, Faschingskostüm, Flaschendrehen, Geburtstag, Geburtstagskuchen, Girlande,
  Gutschein, Halloween, Hochzeit, Hochzeitstorte, Karneval, Knallbonbon, Konfetti, Lampion, Lichterkette, Luftschlange, Maibaum,
  Muttertag, Nikolaus, Oktoberfest, Osterei, Osternest, Party, Partyhut, Polonaise, Silvester, Valentinstag, Weihnachtskugel,
  Weihnachtsmann, Wunschzettel`,
  // Tun
  `Angeln, Anstoßen, Aufwachen, Backen, Balancieren, Beten, Bügeln, Campen, Duschen, Einkaufen, Einparken, Einschlafen, Erschrecken,
  Fallen, Fliegen, Flüstern, Frieren, Gähnen, Gießen, Grillen, Hüpfen, Jonglieren, Kitzeln, Klatschen, Klauen, Kochen, Kriechen, Küssen,
  Lachen, Lesen, Malen, Meditieren, Nähen, Niesen, Pfeifen, Picknicken, Pinkeln, Pupsen, Putzen, Rasieren, Rülpsen, Schlafen, Schminken,
  Schnarchen, Schreien, Schwimmen, Schwitzen, Stolpern, Streiten, Stricken, Tanzen, Tauchen, Telefonieren, Träumen, Umarmen, Umziehen,
  Verstecken, Wandern, Weinen, Winken, Zelten, Zwinkern`,
  // Gefühle und Zustände
  `Albtraum, Angst, Applaus, Erkältung, Durst, Eifersucht, Fernweh, Fieber, Gedanke, Geheimnis, Glück, Hitze, Hunger, Idee, Kälte,
  Langeweile, Lärm, Liebe, Liebeskummer, Müdigkeit, Muskelkater, Panik, Pech, Schlaf, Schluckauf, Sonnenbrand, Stille, Stress, Traum,
  Verliebt, Wut, Zahnschmerzen, Zeit`,
  // Dinge
  `Absperrband, Abzeichen, Banknote, Benzinkanister, Bombe, Bumerang, Dynamit, Fass, Feuerzeug, Fischernetz, Fußabdruck, Geld, Geldbeutel,
  Goldbarren, Handschellen, Holzscheit, Karton, Kartoffelsack, Kaugummiautomat, Kreditkarte, Krücke, Lottoschein, Luftpolsterfolie,
  Megafon, Münze, Mülltonne, Pfandflasche, Periskop, Pfeil, Pistole, Ritterhelm, Rettungsring, Safe, Schild, Schlagloch, Sparschwein,
  Stacheldraht, Steinschleuder, Stoppschild, Streichholz, Strichcode, Strickleiter, Stützrad, Verkehrshütchen, Wegweiser, Zielfernrohr,
  Zigarette`,
  // Medizin
  `Blutdruck, Fieberthermometer, Gips, Herzschlag, Hörgerät, Impfung, Rollator, Röntgenbild, Spritze, Tablette, Verband, Zahnspange`,
  // Urlaub
  `Ansichtskarte, Bikinistreifen, Cocktailschirm, Hotelzimmer, Jetlag, Reisepass, Rettungsweste, Safari, Schlafsack, Sonnencreme, Souvenir,
  Strandkorb, Stadtplan, Taucherbrille, Zoll`,
  // Zum Knobeln
  `Affentheater, Armleuchter, Brandblase, Brillenschlange, Drahtesel, Eselsbrücke, Faulpelz, Fleischwolf, Frechdachs, Glückspilz,
  Handschuhfach, Hosenstall, Kuhhandel, Leseratte, Luftschloss, Nachteule, Naschkatze, Ohrfeige, Papiertiger, Pechvogel, Partylöwe,
  Rabenmutter, Sandkastenliebe, Schlafmütze, Schneckenpost, Schweinehund, Stubenhocker, Wasserhose, Wolfsrudel, Zaunpfahl, Zitronenfalter,
  Zungenbrecher`,
].flatMap(list);

export const SPY_WORDS = {
  Tiere: list('Pinguin, Papagei, Hai, Delfin, Igel, Maulwurf, Fledermaus, Eule, Wolf, Fuchs, Biene, Wespe, Frosch, Kröte, Känguru, Giraffe'),
  Essen: list('Pizza, Flammkuchen, Döner, Dürüm, Pommes, Kroketten, Lasagne, Cannelloni, Pfannkuchen, Waffel, Currywurst, Hotdog, Sushi, Frühlingsrolle, Brezel, Croissant'),
  Orte: list('Flughafen, Bahnhof, Schwimmbad, Strand, Kino, Theater, Krankenhaus, Arztpraxis, Bäckerei, Café, Zoo, Zirkus, Bibliothek, Museum, Campingplatz, Jugendherberge'),
  Berufe: list('Pilot, Lokführer, Zahnarzt, Tierarzt, Feuerwehrmann, Polizist, Friseur, Kosmetiker, Koch, Bäcker, Lehrer, Erzieher, Gärtner, Förster, Richter, Anwalt'),
  Zuhause: list('Kühlschrank, Gefriertruhe, Badewanne, Dusche, Staubsauger, Besen, Sofa, Sessel, Kissen, Bettdecke, Toaster, Wasserkocher, Wecker, Wanduhr, Spiegel, Fenster'),
  Freizeit: list('Angeln, Tauchen, Schnorcheln, Bowling, Minigolf, Karaoke, Tanzen, Schach, Dame, Klettern, Wandern, Camping, Grillen, Skifahren, Rodeln, Fotografieren'),
  Internet: list('Passwort, PIN-Code, Discord, WhatsApp, Livestream, Videoanruf, Meme, GIF, Selfie, Profilbild, Podcast, Hörbuch, WLAN, Bluetooth, Emoji, Sticker'),
  Fantasie: list('Drache, Dinosaurier, Vampir, Werwolf, Zombie, Mumie, Geist, Skelett, Einhorn, Pegasus, Meerjungfrau, Fee, Zauberer, Hexe, Riese, Troll'),
  Fahrzeuge: list('Fahrrad, Roller, Motorrad, Mofa, Bus, Straßenbahn, Zug, U-Bahn, Segelboot, Kanu, Hubschrauber, Flugzeug, Traktor, Bagger, Skateboard, Inlineskates'),
  Sport: list('Fußball, Handball, Basketball, Volleyball, Tennis, Tischtennis, Badminton, Squash, Boxen, Ringen, Judo, Karate, Golf, Hockey, Surfen, Segeln'),
};
