/* Chinese names of the tiles, one character each: h = the character, written as on the tile, p = pinyin,
 * s = roughly how it sounds to an English ear, en = what it means, clip = recording in audio/.
 * Circles, sticks and ten thousands are called by their number, except the first stick, the chicken. */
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
    { h: '東', p: 'dōng', s: 'doong', en: 'east', clip: 'dong' },
    { h: '南', p: 'nán', s: 'nahn', en: 'south', clip: 'nan' },
    { h: '西', p: 'xī', s: 'shee', en: 'west', clip: 'xi' },
    { h: '北', p: 'běi', s: 'bay', en: 'north', clip: 'bei' },
    { h: '中', p: 'zhōng', s: 'joong', en: 'middle', clip: 'zhong' },
    { h: '發', p: 'fā', s: 'fah', en: 'get rich', clip: 'fa' },
    { h: '白', p: 'bái', s: 'bye', en: 'white', clip: 'bai' }];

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
    if (k === 9) return { h: '鸡', p: 'jī', s: 'jee', en: 'chicken', clip: 'ji' };
    const n = (k % 9) + 1;
    return Object.assign({ en: String(n), clip: 'n' + n }, NUMBERS[n]);
  }
  root.NAMES = { NUMBERS, SUITS, HONOURS, CALLS, TONES, of };
  if (typeof module === 'object' && module.exports) module.exports = root.NAMES;
})(typeof globalThis === 'object' ? globalThis : this);
