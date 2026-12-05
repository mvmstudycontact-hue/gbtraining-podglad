// Polska typografia: twarde spacje wstawiane w całym tekście strony.
// Działa na każdym tekście w <body>, więc nowe akapity nie wymagają ręcznego &nbsp;.
// Musi być wczytany przed pozostałymi skryptami, bo zmienia łamanie wierszy.
(() => {
  const NB = "\u00a0";
  const SKIP = "script, style, svg, title, code, pre, textarea";

  // 1. Jednoliterowe spójniki i przyimki oraz krótkie przyimki nie zostają na końcu wiersza.
  const SHORT = /(^|[\s\u00a0(„"–-])([aiouwzAIOUWZ]|do|na|od|po|ze|we|za|ku|że|bo|by|Do|Na|Od|Po|Ze|We|Za|Ku)[ \t\r\n]+(?=\S)/g;
  // 2. Liczba trzyma się jednostki lub rzeczownika, a liczby porządkowe następnego słowa.
  const UNIT = /(\d\.?)\s+(zł|lat|lata|roku|rok|r\.|km|min|godz\.|osób|osoby|zawodników|zawodnik)(?![\p{L}])/gu;
  // 3. Zbitki, których nie wolno rozdzielać.
  const FIXED = [
    [/(\d)\s+na\s+(\d)/g, "$1" + NB + "na" + NB + "$2"],
    [/\b(IV|III|II)\s+(lig)/g, "$1" + NB + "$2"],
    [/(\d{3})\s(?=\d{3}\b)/g, "$1" + NB],
    [/\s+([–—])\s+/g, NB + "$1 "],
    [/\b(np\.|tj\.|tzn\.|ul\.|al\.|tel\.|nr)\s+(?=\S)/g, "$1" + NB],
  ];

  function fix(text) {
    let out = text;
    for (const [pattern, replacement] of FIXED) out = out.replace(pattern, replacement);
    out = out.replace(UNIT, "$1" + NB + "$2");
    // Dwa przebiegi, bo krótkie słowa bywają obok siebie („i w”, „a z”).
    out = out.replace(SHORT, "$1$2" + NB).replace(SHORT, "$1$2" + NB);
    return out;
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (!node.nodeValue.trim() || node.parentElement.closest(SKIP)) continue;
    const fixed = fix(node.nodeValue);
    if (fixed !== node.nodeValue) node.nodeValue = fixed;
  }

  // 4. Ostatni wiersz akapitu nie kończy się pojedynczym krótkim słowem.
  //    Pomijamy wąskie karty i krótkie teksty, w których sklejenie mogłoby wypchnąć słowo poza ramkę.
  for (const block of document.querySelectorAll("p, li, dd, blockquote, figcaption")) {
    if (block.closest(SKIP) || block.closest(".card, .btn, .seg, nav")) continue;
    if (block.textContent.trim().length < 60) continue;
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let last = null;
    while (texts.nextNode()) if (texts.currentNode.nodeValue.trim()) last = texts.currentNode;
    if (!last || last.parentElement.closest(SKIP)) continue;
    const match = last.nodeValue.match(/^([\s\S]*\S)[ \t\n\r]+(\S+)(\s*)$/);
    if (!match) continue;
    const before = match[1].split(/[\s\u00a0]+/).pop();
    if (match[2].length <= 10 && before.length + match[2].length <= 20) {
      last.nodeValue = match[1] + NB + match[2] + match[3];
    }
  }
})();
