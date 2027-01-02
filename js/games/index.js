// Neues Spiel? Datei anlegen, hier eintragen, fertig. Aufbau siehe README.
import malen from './malen.js';
import stadt from './stadt.js';
import spion from './spion.js';
import quiz from './quiz.js';
import schaetz from './schaetz.js';
import schlecht from './schlecht.js';
import galgen from './galgen.js';
import karten from './karten.js';
import farbe from './farbe.js';
import claim from './claim.js';
import verrat from './verrat.js';
export const GAMES = [malen, stadt, spion, quiz, schaetz, schlecht, galgen, karten, farbe, claim, verrat];
// Der Staubsauger-Simulator (sauger.js) ist herausgenommen. Seine Dateien bleiben: js/sauger/ton.js macht den Ton
// für alle Spiele, assets/sauger/basis.glb die Hüte im Farbchaos. Zurückholen: hier und in index.html (CSS) wieder eintragen.
// Auch Pfand-Chaos (pfand.js) ist herausgenommen, alle Dateien bleiben. Zurückholen: hier und in index.html (pfand.css, pfand-juice.css).
