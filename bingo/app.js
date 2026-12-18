(() => {
  "use strict";

  const items = Array.isArray(window.BINGO_ITENS) ? window.BINGO_ITENS : [];
  const TOTAL_CARTELAS = 100;
  const CELLS_PER_CARD = 24;
  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

  function hash(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) {
      value ^= text.charCodeAt(i);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }

  function rng(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function validate() {
    if (items.length < CELLS_PER_CARD) throw new Error("O banco precisa ter pelo menos 24 itens.");
    const answers = new Set();
    for (const item of items) {
      if (!["frase", "pergunta"].includes(item.tipo) || !item.chamada || !item.resposta) throw new Error("Há um item incompleto em conteudo.js.");
      const key = item.resposta.trim().toLocaleLowerCase("pt-BR");
      if (answers.has(key)) throw new Error(`Resposta repetida no banco: ${item.resposta}`);
      answers.add(key);
    }
  }

  const contentVersion = hash(JSON.stringify(items));
  const storageKey = `bingo-nuces-sorteio-${contentVersion}`;
  let drawn = [];
  let revealed = true;

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved && Array.isArray(saved.drawn) && saved.drawn.every((n) => Number.isInteger(n) && n >= 0 && n < items.length) && new Set(saved.drawn).size === saved.drawn.length) {
      drawn = saved.drawn;
      revealed = Boolean(saved.revealed);
    }
  } catch (_) { /* O site continua funcionando sem armazenamento local. */ }

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ drawn, revealed })); } catch (_) { /* Sem armazenamento local. */ }
  }

  function randomIndex(max) {
    if (globalThis.crypto && crypto.getRandomValues) {
      const value = new Uint32Array(1);
      crypto.getRandomValues(value);
      return value[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function renderDraw() {
    const last = drawn.length ? items[drawn[drawn.length - 1]] : null;
    $("drawNumber").textContent = `${String(drawn.length).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
    $("drawType").textContent = last ? (last.tipo === "pergunta" ? `Pergunta · ${last.tema || "Pesquisa"}` : "Frase de pesquisa") : "Prontos para começar";
    $("drawPrompt").textContent = last ? last.chamada : "A primeira chamada está a um clique.";
    $("answerBox").hidden = !last || last.tipo !== "pergunta" || !revealed;
    $("drawAnswer").textContent = last && last.tipo === "pergunta" ? last.resposta : "";
    $("revealButton").hidden = !last || last.tipo !== "pergunta" || revealed;
    $("drawButton").disabled = drawn.length === items.length;
    $("drawButton").innerHTML = drawn.length === items.length ? "Todas as chamadas saíram" : 'Sortear chamada <span aria-hidden="true">→</span>';
    $("undoButton").disabled = drawn.length === 0;
    $("historyCount").textContent = `${drawn.length} ${drawn.length === 1 ? "sorteada" : "sorteadas"}`;

    $("historyList").innerHTML = drawn.length ? [...drawn].reverse().map((id, reverseIndex) => {
      const item = items[id];
      const number = drawn.length - reverseIndex;
      const showAnswer = item.tipo === "pergunta" && (reverseIndex > 0 || revealed);
      return `<li><span class="history-number">${String(number).padStart(2, "0")}</span><div><small>${item.tipo === "pergunta" ? escapeHtml(item.tema || "Pergunta") : "Frase"}</small><strong>${escapeHtml(item.chamada)}</strong>${showAnswer ? `<span class="history-answer">→ ${escapeHtml(item.resposta)}</span>` : ""}</div></li>`;
    }).join("") : '<li class="empty-history">As chamadas aparecerão aqui.</li>';
  }

  function drawNext() {
    const remaining = items.map((_, index) => index).filter((index) => !drawn.includes(index));
    if (!remaining.length) return;
    drawn.push(remaining[randomIndex(remaining.length)]);
    revealed = items[drawn[drawn.length - 1]].tipo === "frase";
    save();
    renderDraw();
  }

  function cardItems(number) {
    const seed = hash(`${contentVersion}:NUCES:2026:${number}`);
    return shuffle(items.map((_, index) => index), rng(seed)).slice(0, CELLS_PER_CARD);
  }

  function cardHtml(number) {
    const selection = cardItems(number);
    const cells = [];
    for (let position = 0, next = 0; position < 25; position++) {
      if (position === 12) cells.push('<div class="card-cell free-cell"><span>✦</span><strong>LIVRE</strong></div>');
      else cells.push(`<div class="card-cell">${escapeHtml(items[selection[next++]].resposta)}</div>`);
    }
    return `<article class="bingo-card"><header><div class="card-title"><span class="card-mark">✦</span><span><strong>BINGO DE NATAL</strong><small>NUCES · UFPB · 2026</small></span></div><span class="card-number">CARTELA ${String(number).padStart(2, "0")}</span></header><div class="card-grid">${cells.join("")}</div><footer><span>Farmácia · pesquisa · cuidado</span><span>Marque a frase ou resposta sorteada</span></footer></article>`;
  }

  function renderCards() {
    $("sampleCard").innerHTML = cardHtml(1);
    const sheets = [];
    for (let number = 1; number <= TOTAL_CARTELAS; number += 4) {
      sheets.push(`<section class="print-sheet">${cardHtml(number)}${cardHtml(number + 1)}${cardHtml(number + 2)}${cardHtml(number + 3)}</section>`);
    }
    $("printSheets").innerHTML = sheets.join("");
  }

  function showError(error) {
    document.querySelector("main").innerHTML = `<section class="wrap error-box"><h1>O banco de itens precisa de ajuste</h1><p>${escapeHtml(error.message)}</p><p>Revise o arquivo <code>conteudo.js</code> antes de imprimir ou sortear.</p></section>`;
  }

  try {
    validate();
    $("countItems").textContent = items.length;
    renderCards();
    renderDraw();
    $("drawButton").addEventListener("click", drawNext);
    $("revealButton").addEventListener("click", () => { revealed = true; save(); renderDraw(); });
    $("undoButton").addEventListener("click", () => { drawn.pop(); revealed = true; save(); renderDraw(); });
    $("resetButton").addEventListener("click", () => {
      if (confirm("Reiniciar o sorteio e apagar o histórico deste navegador?")) { drawn = []; revealed = true; save(); renderDraw(); }
    });
    $("printButton").addEventListener("click", () => window.print());
  } catch (error) { showError(error); }
})();
