/* Chinese names of the tiles: h = characters, p = pinyin, s = roughly how it sounds to an English ear,
 * en = what it means, clip = recording in audio/. Circles, sticks and ten thousands are number + suit. */
(function (root) {
  'use strict';
  const NUMBERS = [null,
    { h: '一', p: 'yī', s: 'ee' }, { h: '二', p: 'èr', s: 'ar' }, { h: '三', p: 'sān', s: 'sahn' },
    { h: '四', p: 'sì', s: 'suh' }, { h: '五', p: 'wǔ', s: 'woo' }, { h: '六', p: 'liù', s: 'lyoh' },
    { h: '七', p: 'qī', s: 'chee' }, { h: '八', p: 'bā', s: 'bah' }, { h: '九', p: 'jiǔ', s: 'jyoh' }];

  const SUITS = [
    { key: 'c', h: '饼', p: 'bǐng', s: 'bing', en: 'flat round cakes', title: 'Circles', clip: 'bing', also: { h: '筒', p: 'tǒng', clip: 'tong' } },
    { key: 's', h: '条', p: 'tiáo', s: 'tyow', en: 'strips', title: 'Sticks', clip: 'tiao', also: { h: '索', p: 'suǒ', clip: 'suo' } },
    { key: 'm', h: '万', p: 'wàn', s: 'wahn', en: 'ten thousand', title: 'Ten thousands', clip: 'wan' }];

  const HONOURS = [
    { h: '东风', p: 'dōng fēng', s: 'doong fung', en: 'east wind', clip: 'we' },
    { h: '南风', p: 'nán fēng', s: 'nahn fung', en: 'south wind', clip: 'ws' },
    { h: '西风', p: 'xī fēng', s: 'shee fung', en: 'west wind', clip: 'ww' },
    { h: '北风', p: 'běi fēng', s: 'bay fung', en: 'north wind', clip: 'wn' },
    { h: '红中', p: 'hóng zhōng', s: 'hoong joong', en: 'red middle', clip: 'dr' },
    { h: '发财', p: 'fā cái', s: 'fah tsigh', en: 'strike it rich', clip: 'dg' },
    { h: '白板', p: 'bái bǎn', s: 'bye bahn', en: 'white board', clip: 'dw' }];

  const CALLS = [
    { h: '碰', p: 'pèng', s: 'pung', en: 'Pung: I take it for three of a kind', clip: 'peng' },
    { h: '吃', p: 'chī', s: 'chrr', en: 'Series: I take it for a run (“eat”)', clip: 'chi' },
    { h: '杠', p: 'gàng', s: 'gahng', en: 'Kong: four of a kind', clip: 'gang' },
    { h: '开门', p: 'kāi mén', s: 'kigh mun', en: 'Open the door', clip: 'kaimen' },
    { h: '听牌', p: 'tīng pái', s: 'ting pie', en: 'One tile from winning (“listening”)', clip: 'ting' },
    { h: '胡', p: 'hú', s: 'hoo', en: 'I win', clip: 'hu' }];

  const TONES = [
    { p: 'yī', en: 'high and level', clip: 't1' }, { p: 'yí', en: 'rising, like “what?”', clip: 't2' },
    { p: 'yǐ', en: 'low, dipping', clip: 't3' }, { p: 'yì', en: 'falling, like “no!”', clip: 't4' }];

  // the name of tile kind k (see engine.js for the numbering)
  function of(k) {
    if (k >= 27) return HONOURS[k - 27];
    const suit = SUITS[(k / 9) | 0], n = (k % 9) + 1, num = NUMBERS[n];
    if (k === 9) return { h: '幺鸡', p: 'yāo jī', s: 'yow jee', en: 'little chicken', clip: 's1', also: { h: '一条', p: 'yī tiáo', clip: 'yitiao' } };
    return { h: num.h + suit.h, p: num.p + ' ' + suit.p, s: num.s + ' ' + suit.s, en: n + ' ' + ['circles', 'sticks', 'ten thousands'][(k / 9) | 0].replace(n === 1 ? /s$/ : /$^/, ''), clip: suit.key + n };
  }
  root.NAMES = { NUMBERS, SUITS, HONOURS, CALLS, TONES, of };
  if (typeof module === 'object' && module.exports) module.exports = root.NAMES;
})(typeof globalThis === 'object' ? globalThis : this);
