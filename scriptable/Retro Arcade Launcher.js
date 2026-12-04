// Variables used by Scriptable.
// icon-color: deep-purple; icon-glyph: gamepad;
//
// RETRO ARCADE launcher for Scriptable
// Opens the arcade hub (index.html). From there you pick a game, and each
// game's back arrow returns you to the hub, all inside this one window.
//
// SETUP
// 1. In the Files app, open iCloud Drive > Scriptable and make a folder named RetroArcade.
// 2. Put index.html in it, plus a folder named games holding the game files:
//      Scriptable/RetroArcade/index.html
//      Scriptable/RetroArcade/games/spore-storm.html
//      Scriptable/RetroArcade/games/hive-heist.html
// 3. Run this script (or add it to your Home Screen via Shortcuts).
//
// SCORE BACKUP
// High scores live in the web view's storage. As a safety net this script also
// copies every "arcade.*" save into RetroArcade/arcade-save.json when you close
// the arcade, and puts back anything missing the next time you open it.

const FOLDER = "RetroArcade";
const SAVE_FILE = "arcade-save.json";

const fm = FileManager.iCloud();
const root = fm.joinPath(fm.documentsDirectory(), FOLDER);
const hub = fm.joinPath(root, "index.html");
const savePath = fm.joinPath(root, SAVE_FILE);

async function fail(title, message) {
  const a = new Alert();
  a.title = title; a.message = message; a.addAction("OK");
  await a.present();
}


async function main() {
  if (!fm.fileExists(hub)) {
    await fail("Retro Arcade not found",
      "Make a folder named " + FOLDER + " in iCloud Drive › Scriptable, put index.html and the games folder in it, then run this again.");
    return;
  }

  // make sure every file is downloaded from iCloud before the web view needs it
  await fm.downloadFileFromiCloud(hub);
  const gamesDir = fm.joinPath(root, "games");
  if (fm.fileExists(gamesDir)) {
    for (const name of fm.listContents(gamesDir)) {
      if (name.toLowerCase().endsWith(".html")) await fm.downloadFileFromiCloud(fm.joinPath(gamesDir, name));
    }
  }

  // read the backup of saves (scores, mute)
  let backup = {};
  try {
    if (fm.fileExists(savePath)) {
      await fm.downloadFileFromiCloud(savePath);
      backup = JSON.parse(fm.readString(savePath)) || {};
    }
  } catch (e) { backup = {}; }

  const wv = new WebView();
  await wv.loadFile(hub);

  // put back any save the web view has lost, then tell the hub to redraw its scores
  try {
    await wv.evaluateJavaScript(
      "(function(b){try{for(var k in b){if(k.indexOf('arcade.')===0&&localStorage.getItem(k)==null)localStorage.setItem(k,b[k]);}}catch(e){}" +
      "if(window.arcadeRefresh)window.arcadeRefresh();return 1;})(" + JSON.stringify(backup) + ")");
  } catch (e) {}

  await wv.present(true); // full screen; returns when you close the arcade

  // copy the current saves into the backup file
  try {
    const json = await wv.evaluateJavaScript(
      "(function(){var o={};try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k.indexOf('arcade.')===0)o[k]=localStorage.getItem(k);}}catch(e){}return JSON.stringify(o);})()");
    const now = JSON.parse(json || "{}");
    if (Object.keys(now).length) fm.writeString(savePath, JSON.stringify(Object.assign(backup, now), null, 1));
  } catch (e) {}
}

await main();
Script.complete();
