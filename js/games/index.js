// Neues Spiel? Datei anlegen, hier eintragen, fertig. Aufbau siehe README.
import malen from './malen.js';
import stadt from './stadt.js';
import spion from './spion.js';
import quiz from './quiz.js';
import schaetz from './schaetz.js';
import schlecht from './schlecht.js';
import farbe from './farbe.js';
import pfand from './pfand.js';
import claim from './claim.js';
export const GAMES = [malen, stadt, spion, quiz, schaetz, schlecht, farbe, pfand, claim];
// Der Staubsauger-Simulator (sauger.js) ist herausgenommen. Seine Dateien bleiben: js/sauger/ton.js macht den Ton
// für alle Spiele, assets/sauger/basis.glb die Hüte im Farbchaos. Zurückholen: hier und in index.html (CSS) wieder eintragen.
