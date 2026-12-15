// Every game the lobby offers, in the order shown.
const polls = require('./polls');
const sheds = require('./sheds');
const tricks = require('./tricks');

module.exports = {
  imposter: require('./imposter'),
  wyr: polls.wyr,
  likely: polls.likely,
  trivia: require('./trivia'),
  bluff: require('./bluff'),
  samepage: require('./samepage'),
  wordspies: require('./wordspies'),
  spyhunt: require('./spyhunt'),
  sketch: require('./sketch'),
  drawphone: require('./drawphone'),
  colorclash: sheds.colorclash,
  crazy8: sheds.crazy8,
  hearts: tricks.hearts,
  spades: tricks.spades,
  gems: require('./gems'),
  ludo: require('./ludo'),
  mafia: require('./mafia'),
  holdem: require('./holdem'),
};
