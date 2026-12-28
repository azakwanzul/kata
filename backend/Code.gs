/**
 * Kata sync: keeps one copy of each game's progress in this Google Sheet.
 * The web address is public. Progress is only given to a device that was unlocked with the code in the Code tab.
 *
 * @OnlyCurrentDoc  (limits this script's access to this one spreadsheet)
 */
const GAMES = ["spanish", "mandarin", "japanese", "arabic", "geography", "cfa", "french", "urdu"]; // add new games at the end and never take one out: the place in this list is the row in the sheet. cfa is an old game whose row may still hold progress
const TRIES = 10; // wrong codes allowed per hour, from everyone together
const CELL = 45000; // a cell holds at most 50,000 characters, so longer progress continues in the next cells

// Opening the address in a browser only says that it works
function doGet() {
  return answer(() => ({ app: "kata", ok: true }));
}

// { op: "unlock", code }                        -> a long key for this device, if the code is right
// Everything else needs that key as "token":
// { op: "get", have: { spanish: 3 } }           -> the games whose version is not the one you have
// { op: "put", game, rev, data }                -> saves it, unless another device saved first
function doPost(e) {
  return answer(() => {
    const ask = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (ask.op === "unlock") return unlock(ask.code);
    if (!isUnlocked(ask.token)) return { app: "kata", error: "locked" };
    if (ask.op === "get") return { app: "kata", games: changed(ask.have || {}) };
    if (ask.op !== "put" || GAMES.indexOf(ask.game) < 0 || typeof ask.data !== "string" || !ask.data || ask.data.length > 4000000) return { app: "kata", error: "invalid" };

    // One at a time, so two devices saving together can't overwrite each other
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      const row = GAMES.indexOf(ask.game) + 2;
      const now = readRow(row);
      if (now.rev !== Number(ask.rev)) return { app: "kata", conflict: now };
      const rev = Math.max(now.rev + 1, Date.now()); // the time, so a number is never used twice even if the sheet is emptied
      writeRow(row, ask.game, rev, ask.data);
      SpreadsheetApp.flush();
      return { app: "kata", rev: rev };
    } finally {
      lock.releaseLock();
    }
  });
}

function answer(work) {
  let result;
  try {
    result = work();
  } catch (error) {
    console.error(error);
    result = { app: "kata", error: "busy" };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// The Code tab: B1 is the code its owner chose, B4 to B7 are this script's own notes
function codeSheet() {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = file.getSheetByName("Code");
  if (!sheet) {
    sheet = file.insertSheet("Code");
    sheet.getRange(1, 2, 7, 1).setNumberFormat("@"); // plain text, so a code can start with 0
    sheet.getRange(1, 1, 7, 1).setValues([["Type your Kata code in B1 (6 or more characters)"], ["Changing it locks every device until the new code is typed"], [""], ["Script use, please leave: device key"], ["Code the key belongs to"], ["Wrong tries"], ["Hour of those tries"]]);
  }
  return sheet;
}

function readCode(sheet) {
  const cells = sheet.getRange(1, 2, 7, 1).getDisplayValues().map((row) => row[0]);
  return { code: plain(cells[0]), token: cells[3], used: cells[4], wrong: Number(cells[5]) || 0, hour: cells[6] };
}

function plain(code) {
  return String(code === undefined || code === null ? "" : code).trim().toLowerCase();
}

function isUnlocked(token) {
  const now = readCode(codeSheet());
  return now.code.length >= 6 && now.used === now.code && now.token.length > 30 && token === now.token;
}

function unlock(code) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sheet = codeSheet();
    const now = readCode(sheet);
    if (now.code.length < 6) return { app: "kata", error: "no code" };
    const hour = String(Math.floor(Date.now() / 3600000));
    const wrong = now.hour === hour ? now.wrong : 0;
    if (wrong >= TRIES) return { app: "kata", error: "wait" };
    if (plain(code) !== now.code) {
      sheet.getRange(6, 2, 2, 1).setValues([[String(wrong + 1)], [hour]]);
      SpreadsheetApp.flush();
      return { app: "kata", error: "wrong" };
    }
    let token = now.token;
    if (now.used !== now.code || token.length <= 30) {
      token = Utilities.getUuid() + Utilities.getUuid();
      sheet.getRange(4, 2, 2, 1).setValues([[token], [now.code]]);
      SpreadsheetApp.flush();
    }
    return { app: "kata", token: token };
  } finally {
    lock.releaseLock();
  }
}

function progressSheet() {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = file.getSheetByName("Progress");
  if (!sheet) {
    sheet = file.insertSheet("Progress");
    sheet.getRange(1, 1, 1, 4).setValues([["Game", "Last saved", "Version", "Progress (please do not edit)"]]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function changed(have) {
  const games = {};
  GAMES.forEach((game, i) => {
    const now = readRow(i + 2);
    if (now.rev !== Number(have[game] || 0)) games[game] = now;
  });
  return games;
}

// { rev: 0, data: "" } when nothing was saved yet
function readRow(row) {
  const sheet = progressSheet();
  if (sheet.getLastRow() < row) return { rev: 0, data: "" };
  const cells = sheet.getRange(row, 1, 1, Math.max(4, sheet.getLastColumn())).getValues()[0];
  return { rev: Number(cells[2]) || 0, data: cells.slice(3).map((part) => String(part).slice(1)).join("") };
}

function writeRow(row, game, rev, data) {
  const sheet = progressSheet();
  const cells = [game, new Date(), rev];
  for (let i = 0; i < data.length; i += CELL) cells.push("~" + data.slice(i, i + CELL)); // the ~ stops the sheet reading it as a formula
  while (cells.length < sheet.getLastColumn()) cells.push("");
  if (sheet.getMaxColumns() < cells.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), cells.length - sheet.getMaxColumns());
  sheet.getRange(row, 1, 1, cells.length).setValues([cells]);
}
