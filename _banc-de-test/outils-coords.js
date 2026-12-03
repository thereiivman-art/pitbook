// Recopie CIRCUIT_COORDS (app.js) dans functions/circuit-coords.json, pour
// la météo du rappel de la veille. « node _banc-de-test/outils-coords.js »
// après avoir ajouté un circuit ; le scénario coords-fonctions vérifie que
// les deux sont identiques.
const fs = require('fs'), path = require('path');
const DEPOT = path.join(__dirname, '..');
function coordsOfApp() {
  const app = fs.readFileSync(path.join(DEPOT, 'app.js'), 'utf8');
  const m = app.match(/var CIRCUIT_COORDS = (\{[\s\S]*?\n  \});/);
  if (!m) throw new Error('CIRCUIT_COORDS introuvable dans app.js');
  return Function('return ' + m[1])();
}
module.exports = { coordsOfApp };
if (require.main === module) {
  fs.writeFileSync(path.join(DEPOT, 'functions', 'circuit-coords.json'), JSON.stringify(coordsOfApp(), null, 0) + '\n');
  console.log('functions/circuit-coords.json à jour');
}
