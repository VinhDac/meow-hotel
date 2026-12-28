'use strict';
// The introduction: three short pages. It opens by itself before the first night of a visit, and behind "How to play" at any time.
// A page: title, one line, the faces of the two cats above the sheet, and either three steps (a picture, a name, a sentence each) or the six powers in two groups and the streak.
const TOUR = (() => {
  const pic = (n, kind = '') => `<img src="img/${n}.webp" alt=""${kind && ` class="${kind}"`}>`, vig = (kind, html) => `<div class="vig ${kind}" aria-hidden="true">${html}</div>`;
  const tiles = (...l) => l.map(x => `<b class="tl${x && ' on'}${x[0] === '+' ? ' now' : ''}">${x.replace('+', '')}</b>`).join(''); // '' is closed, '+K' has just opened
  const wheel = (kind, out, inn) => `<div class="wheel ${kind}">${pic(out, 'ring outer')}${pic(inn, 'ring inner')}${pic('hub-joy', 'hub')}</div>`;
  const heart = 'M0 88C-150-12-108-92-46-88-20-86-4-68 0-52 4-68 20-86 46-88 108-92 150-12 0 88Z';
  return [
    { title: 'How to play', sub: 'Take turns to guess the hidden word.', faces: ['happy', 'look'], foot: 'Hint pictures: Fluent Emoji by Microsoft, MIT License.', three: [
      [vig('aloud', pic('c-head-look') + pic('mic-on') + '<b class="num">30</b>'), 'Say it out loud', '30 seconds a turn. The mic stays on, so just talk.'],
      [vig('spell', `<div class="row">${tiles('B', '', '+A', '')}</div><div class="row"><i class="card on">${pic('flake')}</i><i class="card">${pic('heart')}</i><i class="card">${pic('heart')}</i></div>`), 'No idea? Say pass', 'One more letter opens, and the other one guesses.'],
      [vig('crowned', pic('s-head-shy') + pic('c-head-joy') + pic('crown')), 'Most hearts wins', 'A right answer pays hearts. After 20 questions, the loser owes a wish.'],
    ] },
    { title: 'The wheel', sub: 'Every right answer is a spin.', faces: ['love', 'shock'], three: [
      [vig('whirl', wheel('hers', 'bed-outer', 'bed-inner-s') + wheel('his', 'bed-outer-s', 'bed-inner-c') + pic('c-head-shy') + pic('s-head-shy')), 'Spin it', 'She wins: it lands on his body. He wins: it lands on hers.'],
      [vig('sixty', `<svg viewBox="-125 -112 250 218"><path d="${heart}"/><path d="${heart}"/></svg><b class="num">60</b>`), 'One minute', 'The winner does it to the loser. Mouth and hands only.'],
      [vig('safe', pic('s-head-shock') + '<b class="cry">Pineapple!</b>'), 'Say pineapple', 'Too much? Say it out loud and everything stops.'],
    ] },
    { title: 'Your six powers', sub: 'They show up when you can use them. Say the name, or tap it.', faces: ['smug', 'tease'], streak: [pic('flame').repeat(3), '3 right in a row?', 'Take back 2 used powers.'], six: [
      ['On your turn', 'one use each, full again every 5 questions', [
        [pic('tag-double'), 'Double', 'Behind? Hearts\u00a0×2 this\u00a0turn.'],
        [pic('tag-freeze'), 'Freeze', 'The other one misses a turn.'],
        [pic('tag-peek'), 'Peek', 'Two more letters right now.'],
      ]],
      ['When the wheel stops', 'one use each for the whole night', [
        [pic('tag-late'), 'Two minutes', 'Winner: one minute becomes two.'],
        [pic('tag-pick'), 'My choice', 'Winner: pick the spot and touch.'],
        [pic('tag-swap'), 'Swap', 'Loser: now you touch the winner.'],
      ]],
    ] },
  ];
})();
