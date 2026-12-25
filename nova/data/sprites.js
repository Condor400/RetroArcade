"use strict";
/* =====================================================================
   NOVA — SPRITES AND ICONS (16-bit style)
   ---------------------------------------------------------------------
   A sprite is pixel rows plus the color of each letter ("." is empty).
   Colors use the tokens in palette.js ("player", "pal.gem",
   "enemy.manta.dark", "#rrggbb" ...). Light falls from the top left:
   lit edges use the hi/light tones, the lower right uses dark/deep.

   Ship sprites (ship_*) are square, nose up, and take their colors from
   PALETTE.shipColors, so their rows only use those letters:
     W white  A hull light  M hull mid  D hull shadow  K deepest/seams
     C cyan   c cyan shade  G canopy    B violet  b violet shade  E engine
     N gun muzzle
   The game turns them to CFG.shipHeadings headings, so keep them square and
   centered (any odd size; 9x9 up to 13x13). Hardpoints come from the rows:
     E  the lowest E in each column is an engine nozzle: two or more = twin exhaust
     N  each N is a gun muzzle. With two or more the main gun fires from them in
        turn, left to right (alternating twin fire). None: shots leave the nose.

   Enemy sprites have two animation frames, <name>0 and <name>1, and use
     H enemy hi  A enemy main  B enemy dark  D enemy deep  W white  K black
   ===================================================================== */
const ENEMY_KEYS = id => ({ H: "enemy." + id + ".hi", A: "enemy." + id, B: "enemy." + id + ".dark", D: "enemy." + id + ".deep", W: "#ffffff", K: "#000000" });
// b62 the Vetch castes: one shared chitin shell (H rim, A shell, B shadow, D deep) and a core in the caste's color
// (C core, c core shadow, W white-hot center); the caste colors are PALETTE.colors.enemy.<id>
const VETCH_KEYS = id => ({ H: "#d6c8ff", A: "#8c6cdc", B: "#58429e", D: "#2f2262", C: "enemy." + id, c: "enemy." + id + ".dark", W: "#ffffff", K: "#140c2c" });

const SPRITES = {

  // ---------------- the Nova Fleet (nose up; 11x11, the heavy Aegis and Starforge 13x13) ----------------
  ship_sparrow: { rows: [  // SPARROW (b69): the plain starter fighter, a simple delta with one gun
    ".....W.....",
    ".....A.....",
    "....WAD....",
    "....AGD....",
    "...WAGMD...",
    "..WAMMMMD..",
    ".WAMMcMMMD.",
    "WAMMDEDMMDK",
    "AMK.KEK.KDK",
    ".K...E...K.",
    "..........." ] },
   
    ship_arrow: { rows: [
    ".....M.....",
    ".....M.....",
    "....WCD....",
    "....CFc....",
    "...WAFMD...",
    "..WAMCcMD..",
    ".WACCWccMD.",
    "WACMMCcMcDK",
    "ACK.BEb.KcK",
    "CK...E...Kc",
    "..........." ],
    colors: { W: "#ffffff", 
              A: "#e8faff", 
              M: "#a9c0d6", 
              D: "#62798f", 
              K: "#2c3a52", 
              C: "player", 
              c: "#2a8fb8",  
              B: "violet", 
              b: "#5c45b4", 
              E: "#ffb04a",} },
   
    // b83 WINGMEN: the Sparrow delta in escort green (its own colors, so you never mistake one for your ship)
    ship_wingman: { rows: [
    ".....W.....",
    ".....A.....",
    "....WAD....",
    "....AGD....",
    "...WAGMD...",
    "..WAMMMMD..",
    ".WAMMcMMMD.",
    "WAMMDEDMMDK",
    "AMK.KEK.KDK",
    ".K...E...K.",
    "..........." ],
    colors: { W: "#ffffff", A: "#e2ffe8", M: "#8fd4a4", D: "#4c8a62", K: "#24402e", G: "#1f6a46", c: "#2ab86a", E: "#ffb04a" } },

    ship_sparrow2: { rows: [
            
    ".....M.....",
    ".....M.....",
    "....MAM....",
    "....DGK....",
    "...DAGMK...",
    "..DAMKKMK..",
    ".DAMKbKDMK.",
    ".AMKDBDKDM.",
    "MDK.KEK.KDM",
    ".M...E...M.",
    "..........." ] }, 
   
   ship_arrowLarge: { rows: [ 
      
    ".............",
    "......A......",
    ".....DAM.....",
    ".....ACA.....",
    "....EKCKE....",
    "...AMKCKDA...",
    "..AMAKbKADA..",
    ".AMAKBbBKADA.",
    "AMAKAKBKAKADA",
    "KAKAKDEDKAKAK",
    ".KMK.DED.KMK.",
    "..K.......K..",
    "............." ],
    colors: { A: "#e8faff", M: "#a9c0d6", D: "#62798f", K: "#2c3a52", C: "player", B: "violet", b: "#5c45b4", E: "#ffb04a" } }, 
    
   ship_arrow4: { rows: [
      
    ".............",
    "......A......",
    ".....DAM.....",
    ".....ACA.....",
    "....EKCKE....",
    "...AMKCKDA...",
    "..AMAKbKADA..",
    ".AMAKBbBKADA.",
    "AMAKAKBKAKADA",
    "KAKAKDEDKAKAK",
    ".KMK.DED.KMK.",
    "..K.......K..",
    "............." ],
    colors: { W: "#ffffff", A: "#e8faff", M: "#a9c0d6", D: "#62798f", K: "#2c3a52", C: "player", c: "#2a8fb8", G: "#1f5a96", B: "violet", b: "#5c45b4", E: "#ffb04a", F: "#011d57", H: "#5d0bff", I: "#ff00ff" } }, 
          
   ship_arrowLarge2: { rows: [
      
    "......K......",
    "......F......",
    ".....FAA.....",
    ".....ACA.....",
    "....EKCKE....",
    "...AFKCKMF...",
    "..AFMKbKMAA..",
    ".AFMMbbbDMFA.",
    "AFMDFKBKFDMAA",
    "FMDFMDEDMFDMA",
    "FDFM.DED.MFDF",
    "KMK.......KMK",
    "............." ],
    colors: { A: "#e8faff", M: "#a9c0d6", D: "#69798f", K: "#2c3a52", C: "player", B: "violet", b: "#5c45b4", E: "#ffb04a", F: "#defaff", G: "#0057c3" } },
    
    
      
   ship_ArrowJet: { rows: [
      
    "......K......",
    "......F......",
    ".....FAA.....",
    ".....ACA.....",
    "....EKCKE....",
    "...AFKCKMF...",
    "..AFMKbKMAA..",
    ".AFMKbbbKMFA.",
    "DFMKFKBKFKMAD",
    "DDKFMDEDMFKDD",
    ".KFM.DED.MFK.",
    ".DD.......DD.",
    "............." ],
    colors: { A: "#e8faff", M: "#a9c0d6", D: "#69798f", K: "#2c3a52", C: "player", B: "violet", b: "#5c45b4", E: "#ffb04a", F: "#defaff", G: "#0057c3" } },
  
   ship_sparrowCompact: { rows: [
       
    "....A....",
    "....W....",
    "...WCA...",
    "..WACMA..",
    ".WBWCAbA.",
    "WBbMDMBbM",
    "K.DMEKK.K",
    "...KEK...",
    "....E...." ] },

   ship_sparrowCompactAlt: { rows: [
      
    "...........",
    ".....W.....",
    ".....W.....",
    "....WAM....",
    "....WCA....",
    "...AWCAM...",
    "..AWWGAAM..",
    ".AWWDDDAAA.",
    ".AWDKEKDAA.",
    "..AK.E.KA..",
    "..........." ] },
   
  ship_dart: { rows: [     // COMET: needle nose, two oversized engine pods
    ".....W.....",
    ".....C.....",
    "....WCD....",
    "....AGD....",
    "....AGD....",
    ".W..AcD..D.",
    "WAM.AMD.MDK",
    "AAMWMKMDMDK",
    "AMKAKEKDKDK",
    "AEK.....KED",
    ".E.......E." ] },
  ship_glider: { rows: [   // WRAITH: long rail spine, wide dark stealth wings
    ".....C.....",
    ".....W.....",
    ".....M.....",
    "....WGD....",
    "....AGD....",
    "...WAMMD...",
    "B.WAMcMMD.b",
    "BWAbMKMbMDb",
    "BAb.MEM.bDb",
    "AK.......DK",
    "..........." ] },
  ship_wisp: { rows: [     // PULSE: tiny reactor orb with twin forward prongs
    "...........",
    "...........",
    "...W...M...",
    "...C...c...",
    "...AWCMD...",
    "..WACWcMD..",
    "..ACGGGcD..",
    "..AMcccMD..",
    "...AMKMD...",
    "....KEK....",
    "..........." ] }, 
   
   ship_wisp2: { rows: [
      
    "...........",
    ".....W.....",
    ".....W.....",
    "....WWA....",
    "....WCA....",
    "...AWCAA...",
    "..AWDGDAA..",
    ".AWWKDKAAA.",
    ".AWWKEKAAA.",
    ".KAK.N.KAK.",
    "..........." ] },
   
  ship_bulwark: { rows: [  // AEGIS: shield-nosed heavy, three armor plates, flak barrel
    "......W......",
    ".....WMD.....",
    "...WAAGMDD...",
    "..WAAMGMMMD..",
    ".WAAMMGMMMMD.",
    "WAAMMMCMMMMDK",
    "ADDDDDcDDDDDK",
    "AAMMMBCbMMMDK",
    "AAMMMMcMMMMDK",
    "ADDDDDKDDDDDK",
    "AMMKEKMKEKMDK",
    ".AK.E...E.KD.",
    "............." ] },
  ship_harbinger: { rows: [   // HARBINGER (prototype): Harrow-style forked crescent, relay nodes, captured core
    "..W.....W..",
    "..AW...WD..",
    "..AM...MD..",
    "..AMW.WMD..",
    "B.AMGCGMD.b",
    "BWAMcCcMDDb",
    ".AMMCWCMMD.",
    "..AMMcMMD..",
    "..AKBEbKD..",
    "...K.E.K...",
    "..........." ] },
  ship_hauler: { rows: [   // STARFORGE: mining claws, laser, broad ore hull, twin engines
    ".............",
    "..W.......M..",
    "..AW.....MD..",
    "..AM..C..MD..",
    "..AM..C..MD..",
    "..AMWACMMMD..",
    ".WAAAAGMMMDD.",
    "WAAMMMGMMMMDK",
    "AMBbMMMMMBbDK",
    "AMMMMKKKMMMDK",
    "AMMKEK.KEKMDK",
    ".AK.E...E.KD.",
    "............." ] },

  // ---- 13x13 twin-gun frames (b80): N marks a gun muzzle (shots alternate between them), each
  // lowest E in a column is an engine nozzle. Not on a ship yet: pick one with USE ON SHIP or ships[].sprite.
  ship_talon: { rows: [   // TALON: twin gun booms, twin engines
    "..N.......N..",
    "..K.......K..",
    "..AW..W..MD..",
    "..AM.WCD.MD..",
    "..AM.AGD.MD..",
    "..AMWAGMDMD..",
    ".WAMAMGMMMDD.",
    "WAMMMMcMMMMDK",
    "AMBbMMMMMBbDK",
    "AMMKMDKDMKMDK",
    ".AKEK...KEKD.",
    "..KE.....EK..",
    "............." ] },
  ship_kestrel: { rows: [   // KESTREL: swept interceptor, wing-root guns, twin engines (NOVA PRIME, b80)
    "......W......",
    "......C......",
    ".....WCD.....",
    ".....AGD.....",
    "...N.AGD.N...",
    "...KWAGMDK...",
    "..WAMAcMMMD..",
    ".WAMMMMMMMMD.",
    "WAMBbMMMMBbDK",
    "AMMMKMKMKMMDK",
    ".AK.KEKEK.KD.",
    ".....E.E.....",
    "............." ],
    colors: { W: "#ffffff", A: "#e8faff", M: "#a9c0d6", D: "#62798f", K: "#2c3a52", C: "player", c: "#2a8fb8",   // NOVA PRIME's flagship colors (from ship_arrow)
              G: "#1f5a96", B: "violet", b: "#5c45b4", E: "#ffb04a", N: "#ffe08a" } },
  ship_vanguard: { rows: [   // VANGUARD: broad gunship, shoulder guns, twin engines
    ".............",
    "...N.....N...",
    "...K..W..K...",
    "..WAM.C.MDD..",
    "..AAMWCDMMD..",
    "..AAMAGMMMD..",
    ".WAMMAGMMMDD.",
    "WAMMMMGMMMMDK",
    "ADDDDDcDDDDDK",
    "AMBbMMMMMBbDK",
    "AMMKEKMKEKMDK",
    ".AK.E...E.KD.",
    "....E...E...." ] },
  ship_lynx: { rows: [   // LYNX: forward-swept wings, wingtip guns, twin engines
    "N...........N",
    "K...........K",
    "AW....W....MD",
    ".AW...C...MD.",
    ".AMW.WCD.MD..",
    "..AMWAGMDMD..",
    "..AMAMGMMMD..",
    "...AMMcMMD...",
    "...AMBMbMD...",
    "..WAMKMKMDK..",
    "..AK.E.E.KD..",
    ".....E.E.....",
    "............." ] },
  ship_corsair: { rows: [   // CORSAIR: twin hulls, a gun and an engine on each
    "..N.......N..",
    "..K.......K..",
    ".WAD.....WMD.",
    ".AMD.....AMD.",
    ".AMD..W..AMD.",
    ".AMDWACDDAMD.",
    ".AMMAAGMMMMD.",
    ".AMDMMcMMAMD.",
    ".AMD.BMb.AMD.",
    ".AMD.KKK.AMD.",
    ".AKD.....AKD.",
    "..E.......E..",
    "..E.......E.." ] },

  // ---------------- HUD and pickups ----------------
  mini: { rows: [                  // a spare ship in the HUD
    "..W..",
    ".AWM.",
    ".ACM.",
    "AMKMD" ],
    colors: { A: "pal.pl", W: "#ffffff", C: "pal.plHi", M: "#a9c0d6", D: "#62798f", K: "#2c3a52" } },
  gem: { rows: [
    "...W...",
    "..WHA..",
    ".WHAAM.",
    "WHAAAMB",
    ".AAAMB.",
    "..AMB..",
    "...B..." ],
    colors: { W: "#ffffff", H: "#ffd4f5", A: "pal.gem", M: "#b02a98", B: "#5c1252" } },   // b63: one magenta gem everywhere
  // orbiters: color = type (attack a diamond, breaker a block, shield a ring);
  // level II adds white tips/corners. Breakers shoot meteors, attack enemies.
  // all 3x3, level II too
  orbiter_attack1: { rows: [
    ".C.",
    "CWc",
    ".c." ],
    colors: { C: "player", c: "#2a8fb8", W: "#ffffff" } },
  orbiter_attack2: { rows: [
    ".W.",
    "CWc",
    ".W." ],
    colors: { C: "player", c: "#2a8fb8", W: "#ffffff" } },
  orbiter_breaker1: { rows: [
    "CCc",
    "CWc",
    "ccc" ],
    colors: { C: "#ff9a4a", c: "#a8502a", W: "#ffffff" } },
  orbiter_breaker2: { rows: [
    "WCW",
    "CWc",
    "WcW" ],
    colors: { C: "#ff9a4a", c: "#a8502a", W: "#ffffff" } }, 

  orbiter_shield1: { rows: [
    ".B.",
    "BWB",
    ".B." ],
    colors: { W: "#ffffff",  B: "player" } },
   
  orbiter_shield2: { rows: [
    ".B.",
    "BWB",
    ".B." ],
    colors: { B: "#ffffff",  W: "player" } }, 

  // ---------------- raiders ----------------
  pylon0: { rows: [                // b76: the Spindle's SPORE POD (the b23 pylon): a chitin pod with a charged gold core
    "..H..",
    ".HAB.",
    "HcCcD",
    "AcWcD",
    ".BcB.",
    "..c.." ], colors: VETCH_KEYS("pylon") },
  pylon1: { rows: [
    "..H..",
    ".HAB.",
    "HcWcD",
    "AcCcD",
    ".BcB.",
    ".c..." ], colors: VETCH_KEYS("pylon") },
  relay0: { rows: [                // b76: the Harrow's NERVE NODE (the b18 shield relay): a chitin pod with a cyan core
    "..HHA..",
    ".HAABB.",
    "HAcCcBD",
    "AcCWCcD",
    "BAcCcBD",
    ".BBBDD.",
    "..c.c.." ], colors: VETCH_KEYS("relay") },
  relay1: { rows: [
    "..HHA..",
    ".HAABB.",
    "HAcCcBD",
    "AcCWCcD",
    "BAcCcBD",
    ".BBBDD.",
    ".c...c." ], colors: VETCH_KEYS("relay") },
  manta0: { rows: [   // DRONE (b62 Vetch: chitin shell, one glowing core)
    "H..............D",
    "HA....HHAB....BD",
    ".HAA.HACCAB.ABD.",
    "..HAAACWWCABBD..",
    "....ABcCCcBD....",
    ".....D.BB.D....." ], colors: VETCH_KEYS("manta") },
  manta1: { rows: [
    "......HHAB......",
    "....HHACCABB....",
    ".HHAAACWWCABBBD.",
    "HAA.ABcCCcBD.BBD",
    "A....DB..BD....D",
    "......D..D......" ], colors: VETCH_KEYS("manta") },
  needle0: { rows: [   // STINGER
    "...HA...",
    "H.HCWB.D",
    "AAACCBBD",
    "..BccD..",
    "...DD..." ], colors: VETCH_KEYS("needle") },
  needle1: { rows: [
    "...HA...",
    ".HACWBD.",
    "HAACCBBD",
    "..BccD..",
    "..D..D.." ], colors: VETCH_KEYS("needle") },
  skimmer0: { rows: [   // WEAVER
    "HH..HA..BD",
    "HAAHCWABBD",
    ".AABCcBBD.",
    "..D....D.." ], colors: VETCH_KEYS("skimmer") },
  skimmer1: { rows: [
    "....HA....",
    "HHAHCWABDD",
    "AAABCcBBBD",
    "D.D....D.D" ], colors: VETCH_KEYS("skimmer") },
  lancer0: { rows: [   // RAVAGER: points right; the game flips it
    "HHA....",
    ".HAAAHA",
    "HAcWCAB",
    "ABcCCBD",
    ".BBBBDB",
    "BDD...." ], colors: VETCH_KEYS("lancer") },
  lancer1: { rows: [
    "HHA...H",
    ".HAAA..",
    "HAcWCAB",
    "ABcCCBD",
    ".BBBB..",
    "BDD...D" ], colors: VETCH_KEYS("lancer") },
  mender0: { rows: [   // MENDER (b71): a soft jelly bell, cyan core, tendrils trailing below
    "..HAAB..",
    ".HACWAB.",
    "HAcCCcBD",
    ".BBBBBD.",
    ".c.C.c..",
    "c..c..C.",
    "..c..c.." ], colors: VETCH_KEYS("mender") },
  mender1: { rows: [
    "..HAAB..",
    ".HACWAB.",
    "HAcCCcBD",
    ".BBBBBD.",
    "..c.C.c.",
    ".C..c..c",
    "..c..c.." ], colors: VETCH_KEYS("mender") },
  layer0: { rows: [   // OVERSEER
    "..H.HA.B..",
    ".HAHAABDB.",
    "HAACWWCABD",
    "HABcCCcBBD",
    ".ABBBBBBD.",
    ".B.D..D.D.",
    "....DD...." ], colors: VETCH_KEYS("layer") },
  layer1: { rows: [
    "..H.HA.B..",
    ".HAHAABDB.",
    "HAACWWCABD",
    "HABcCCcBBD",
    ".ABBBBBBD.",
    "B..D..D..D",
    "...D..D..." ], colors: VETCH_KEYS("layer") },
  flit0: { rows: [   // LARVA
    ".HAB.",
    "HCWCB",
    "ABcBD",
    ".D.D." ], colors: VETCH_KEYS("flitter") },
  flit1: { rows: [
    ".HAB.",
    "HCWCB",
    "ABcBD",
    "D...D" ], colors: VETCH_KEYS("flitter") },

  // ---------------- the Harrow (boss, 28x12) ----------------
  // b76 THE HARROW (Connor's boss rework): the ore tender the Vetch grew into. Chitin dome over a grey metal keel, a white
  // commander core, tendrils hanging below (they sway in frame 1). Its metal plates (harrow_plate, harrow_plateT) are
  // drawn on top and tear off one per broken phase (ENEMY_DATA.boss.plates), showing the chitin underneath.
  harrow0: { rows: [
    "...............HHHAAAAAAA...............",
    "............HHHAAABBBBAAAAAA............",
    "..........HHAABBBDDDDDDBBBAAAA..........",
    "........HHAABBDDDKKKKKKDDDBBAAAA........",
    ".......HAABBDDKKcccCCcccKKDDBBAAA.......",
    "..HHHHHAABBDDKcCCCCWWCCCCcKDDBBAAAAAAA..",
    ".HAAAAAABBDDKcCCCWWWWWWCCCcKDDBBAAAAAAA.",
    "HAAcAAABBBDDKcCCCCWWWWCCCCcKDDBBBAAAcAAA",
    "HAAAAAAABBBnmKccccCCCCccccKmnBBBAAAAAAAA",
    "ABBBBBBBBnBBnnnKKKKKKKKKKnnnBBnBBBBBBBBA",
    ".BBBBBBBBnnBBnnnBnnnnnnBnnnBBnnBBBBBBBB.",
    "..ABBAAB.BBBDDBDDDDBBDDDDBDDBBB.BAABBA..",
    "..A.BA.B..BBD.BBDDD..DDDBB.DBB..B.AB.A..",
    "..c..B..c..BD..BD.c..c.DB..DB..c..B..c..",
    "..c..c.....c...c........c...c.....c..c..",
    ".........c....................c........." ],
    colors: Object.assign(VETCH_KEYS("boss"), { m: "#8a909e", n: "#4a4f5c" }) },
  harrow1: { rows: [
    "...............HHHAAAAAAA...............",
    "............HHHAAABBBBAAAAAA............",
    "..........HHAABBBDDDDDDBBBAAAA..........",
    "........HHAABBDDDKKKKKKDDDBBAAAA........",
    ".......HAABBDDKKcccCCcccKKDDBBAAA.......",
    "..HHHHHAABBDDKcCCCCWWCCCCcKDDBBAAAAAAA..",
    ".HAAAAAABBDDKcCCCWWWWWWCCCcKDDBBAAAAAAA.",
    "HAAcAAABBBDDKcCCCCWWWWCCCCcKDDBBBAAAcAAA",
    "HAAAAAAABBBnmKccccCCCCccccKmnBBBAAAAAAAA",
    "ABBBBBBBBnBBnnnKKKKKKKKKKnnnBBnBBBBBBBBA",
    ".BBBBBBBBnnBBnnnBnnnnnnBnnnBBnnBBBBBBBB.",
    "..ABBAAB.BBBDDBDDDDBBDDDDBDDBBB.BAABBA..",
    ".A.BA.B..BBD.BBDDD....DDDBB.DBB..B.AB.A.",
    ".c..B..c..BD..BD.c....c.DB..DB..c..B..c.",
    ".c..c.....c...c..........c...c.....c..c.",
    "........c......................c........" ],
    colors: Object.assign(VETCH_KEYS("boss"), { m: "#8a909e", n: "#4a4f5c" }) },
  harrow_plate: { rows: [          // a wing plate (the right one is drawn flipped)
    "..MMMMM..",
    ".Mmmmmm..",
    "MmmWmmmn.",
    "Mmmmmmmmn",
    "mnnnnnnnn",
    ".n.nn.nn." ],
    colors: { M: "#c8ccd6", m: "#8a909e", n: "#4a4f5c", W: "#ffffff" } },
  harrow_plateT: { rows: [         // the collar plate over its dome
    "..MMMMMMMMmm..",
    "MMmmmnnnnmmmmm" ],
    colors: { M: "#c8ccd6", m: "#8a909e", n: "#4a4f5c", W: "#ffffff" } },
  // the other bosses (data/enemies.js maw, spindle)
  // b76 THE MAW, the Vetch elder: a violet hide dome with a fanged mouth and an orange core deep in its throat. Three
  // mouth states (maw closed, maw_open firing or choking, maw_gape inhaling), 2 frames each (feelers twitch); its
  // chitin scales (maw_plate) tear off at each choke (ENEMY_DATA.maw.plates)
  maw0: { rows: [
    "........H....HHHHHHHHHH....H........",
    "........AHHHHAHHAAAAAAAAHHHA........",
    "......HHHHHHHAAAAAAAAAAAAAAAHB......",
    "....HHHHHHAAAAAAAAAAAAAAAAAAAABB....",
    "...HHHHAAAccAAAAAAAAAAAAAccABBBBB...",
    "..HHHAAAAACWAAAAAAAAAAAAACCBBBBBBB..",
    ".HHAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBB.",
    ".HAAAAAAAAAAAAAAAAAABBBBBBBBBBBBBBB.",
    "HHAAAAAAAAAAAAAAABBBBBBBBBBBBBBBBDDD",
    "HHAAAAAAAAAAAABBBBBBBBBBBBBBBBDDDDDD",
    ".HAAAAAAAAAADDDDDDDDDDDDBBBBDDDDDDD.",
    ".HHAAAAADDWKWKWcCCCCcKWKWKDDDDDDDDD.",
    "..BBAABBBBBBDDDDDDDDDDDDDDDDDDDDDD..",
    "...BBBBBBBBBBBBBBBBBDDDDDDDDDDDDD...",
    ".....BBBBBBBBBBBBDDDDDDDDDDDDDD.....",
    ".......BBBBBBBDDDDDDDDDDDDDDD.......",
    "...........DDDDDDDDDDDDDD...........",
    "...................................." ],
    colors: VETCH_KEYS("maw") },
  maw1: { rows: [
    ".......H.....HHHHHHHHHH.....H.......",
    "........AHHHHAHHAAAAAAAAHHHA........",
    "......HHHHHHHAAAAAAAAAAAAAAAHB......",
    "....HHHHHHAAAAAAAAAAAAAAAAAAAABB....",
    "...HHHHAAAccAAAAAAAAAAAAAccABBBBB...",
    "..HHHAAAAACWAAAAAAAAAAAAACCBBBBBBB..",
    ".HHAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBB.",
    ".HAAAAAAAAAAAAAAAAAABBBBBBBBBBBBBBB.",
    "HHAAAAAAAAAAAAAAABBBBBBBBBBBBBBBBDDD",
    "HHAAAAAAAAAAAABBBBBBBBBBBBBBBBDDDDDD",
    ".HAAAAAAAAAADDDDDDDDDDDDBBBBDDDDDDD.",
    ".HHAAAAADDWKWKWcCCCCcKWKWKDDDDDDDDD.",
    "..BBAABBBBBBDDDDDDDDDDDDDDDDDDDDDD..",
    "...BBBBBBBBBBBBBBBBBDDDDDDDDDDDDD...",
    ".....BBBBBBBBBBBBDDDDDDDDDDDDDD.....",
    ".......BBBBBBBDDDDDDDDDDDDDDD.......",
    "...........DDDDDDDDDDDDDD...........",
    "...................................." ],
    colors: VETCH_KEYS("maw") },
  maw_open0: { rows: [
    "........H....HHHHHHHHHH....H........",
    "........AHHHHAHHAAAAAAAAHHHA........",
    "......HHHHHHHAAAAAAAAAAAAAAAHB......",
    "....HHHHHHAAAAAAAAAAAAAAAAAAAABB....",
    "...HHHHAAAccAAAAAAAAAAAAAccABBBBB...",
    "..HHHAAAAACWAAAAAAAAAAAAACCBBBBBBB..",
    ".HHAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBB.",
    ".HAAAAAAAAAAAAAAAAAABBBBBBBBBBBBBBB.",
    "HHAAAAAAAAAAADDDDDDDDDDBBBBBBBBBBDDD",
    "HHAAAAAAADDDKWKWKWKWKWKWDDDBBBDDDDDD",
    ".HAAAAADDDKKKKKKccccKKKKKWDDDDDDDDD.",
    ".HHAAAADDWKKKKcCWWWWCcKKKWKDDDDDDDD.",
    "..BBAABDDDKWKWKcCWWCcWKWKKDDDDDDDD..",
    "...BBBBBHDDDKKKKKKKKKKKKDDDBDDDDD...",
    ".....BBBBHBBBDDDDDDDDDDDDDBDDDD.....",
    ".......BBBBBBBDDDDDDDDDDDDDDD.......",
    "...........DDDDDDDDDDDDDD...........",
    "...................................." ],
    colors: VETCH_KEYS("maw") },
  maw_open1: { rows: [
    ".......H.....HHHHHHHHHH.....H.......",
    "........AHHHHAHHAAAAAAAAHHHA........",
    "......HHHHHHHAAAAAAAAAAAAAAAHB......",
    "....HHHHHHAAAAAAAAAAAAAAAAAAAABB....",
    "...HHHHAAAccAAAAAAAAAAAAAccABBBBB...",
    "..HHHAAAAACWAAAAAAAAAAAAACCBBBBBBB..",
    ".HHAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBB.",
    ".HAAAAAAAAAAAAAAAAAABBBBBBBBBBBBBBB.",
    "HHAAAAAAAAAAADDDDDDDDDDBBBBBBBBBBDDD",
    "HHAAAAAAADDDKWKWKWKWKWKWDDDBBBDDDDDD",
    ".HAAAAADDDKKKKKKccccKKKKKWDDDDDDDDD.",
    ".HHAAAADDWKKKKcCWWWWCcKKKWKDDDDDDDD.",
    "..BBAABDDDKWKWKcCWWCcWKWKKDDDDDDDD..",
    "...BBBBBHDDDKKKKKKKKKKKKDDDBDDDDD...",
    ".....BBBBHBBBDDDDDDDDDDDDDBDDDD.....",
    ".......BBBBBBBDDDDDDDDDDDDDDD.......",
    "...........DDDDDDDDDDDDDD...........",
    "...................................." ],
    colors: VETCH_KEYS("maw") },
  maw_gape0: { rows: [
    "........H....HHHHHHHHHH....H........",
    "........AHHHHAHHAAAAAAAAHHHA........",
    "......HHHHHHHAAAAAAAAAAAAAAAHB......",
    "....HHHHHHAAAAAAAAAAAAAAAAAAAABB....",
    "...HHHHAAAccAAAAAAAAAAAAAccABBBBB...",
    "..HHHAAAAACWAAAAAAAAAAAAACCBBBBBBB..",
    ".HHAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBB.",
    ".HAAAAAAAAADDDDDDDDDDDDDDBBBBBBBBBB.",
    "HHAAAAAADDDDDKWKWKWKWKWDDDDDBBBBBDDD",
    "HHAAAADDDDWKKKKKKKKKKKKKWKDDDDDDDDDD",
    ".HAAADDDWKKKKKKKccccKKKKKKWKDDDDDDD.",
    ".HHAADDDKKKKKKcCWWWWCcKKKKKKDDDDDDD.",
    "..BBADDDWKKKKcCWWWWWWCcKKKWKDDDDDD..",
    "...BBDDDKKWKKKcCCWWCCcKKWKKKDDDDD...",
    ".....BDDDKKKWKWKWKWKWKWKKKKDDDD.....",
    "......HBDDDDKKKKKKKKKKKKDDDDB.......",
    ".......H...DDDDDDDDDDDDDD..B........",
    "...................................." ],
    colors: VETCH_KEYS("maw") },
  maw_gape1: { rows: [
    ".......H.....HHHHHHHHHH.....H.......",
    "........AHHHHAHHAAAAAAAAHHHA........",
    "......HHHHHHHAAAAAAAAAAAAAAAHB......",
    "....HHHHHHAAAAAAAAAAAAAAAAAAAABB....",
    "...HHHHAAAccAAAAAAAAAAAAAccABBBBB...",
    "..HHHAAAAACWAAAAAAAAAAAAACCBBBBBBB..",
    ".HHAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBB.",
    ".HAAAAAAAAADDDDDDDDDDDDDDBBBBBBBBBB.",
    "HHAAAAAADDDDDKWKWKWKWKWDDDDDBBBBBDDD",
    "HHAAAADDDDWKKKKKKKKKKKKKWKDDDDDDDDDD",
    ".HAAADDDWKKKKKKKccccKKKKKKWKDDDDDDD.",
    ".HHAADDDKKKKKKcCWWWWCcKKKKKKDDDDDDD.",
    "..BBADDDWKKKKcCWWWWWWCcKKKWKDDDDDD..",
    "...BBDDDKKWKKKcCCWWCCcKKWKKKDDDDD...",
    ".....BDDDKKKWKWKWKWKWKWKKKKDDDD.....",
    "......HBDDDDKKKKKKKKKKKKDDDDB.......",
    ".......H...DDDDDDDDDDDDDD..B........",
    "...................................." ],
    colors: VETCH_KEYS("maw") },
  maw_plate: { rows: [
    ".DDDD.",
    "DHHAAD",
    "DABBBD",
    ".DDDD." ],
    colors: VETCH_KEYS("maw") },
  // b76 THE BONDED SPINDLE: a swept chitin blade with the fused pilot's amber core in its canopy; the raider hull's
  // last metal plates sit on its wings (spindle_plate, torn off as its hp falls: ENEMY_DATA.spindle.plates)
  spindle0: { rows: [
    "..................HHAA..................",
    "...............HHHAAAAAAA...............",
    "............HHAAABKccKBAAAAA............",
    ".......HHHAAAABBDKcCCcKDBBAAAAAAA.......",
    "HHHHAAAAAAAAABBDKcCWWCcKDBBAAAAAAAAAAAAA",
    "AAAAAAAAABBBBBDDKcCCCCcKDDBBBBBAAAAAAAAA",
    ".DBBBBBBBDDDDDDDDKccccKDDDDDDDDBBBBBBBD.",
    "......DBBBc...DDBBKKKKBBDD...cBBBD......",
    "...........c...DBDcDDcDBD...c...........",
    "................c......c................" ],
    colors: VETCH_KEYS("spindle") },
  spindle1: { rows: [
    "..................HHAA..................",
    "...............HHHAAAAAAA...............",
    "............HHAAABKccKBAAAAA............",
    ".......HHHAAAABBDKcCCcKDBBAAAAAAA.......",
    "HHHHAAAAAAAAABBDKcCWWCcKDBBAAAAAAAAAAAAA",
    "AAAAAAAAABBBBBDDKcCCCCcKDDBBBBBAAAAAAAAA",
    ".DBBBBBBBDDDDDDDDKccccKDDDDDDDDBBBBBBBD.",
    ".....DBBBc...DDBBKKKKBBDD...cBBBD.......",
    "............c...DBDcDDcDBD...c..........",
    "...............c......c................." ],
    colors: VETCH_KEYS("spindle") },
  spindle_plate: { rows: [
    "...MMMMM",
    "MMmmWmmm",
    "nnnnnnnn" ],
    colors: { M: "#c8ccd6", m: "#8a909e", n: "#4a4f5c", W: "#ffffff" } },
};

// 7x7 menu icons ("#" = the item's color, "w" = white), used by boons,
// upgrades, charms and abilities. The game shades the "#" pixels itself
// (lit top-left edges, shadowed bottom-right edges).
const ICONS = {
  heart: [".##.##.", "#######", "#######", ".#####.", "..###..", "...#...", "......."],
  bolt: ["...#...", "..###..", "...#...", "...#...", "...#...", "...#...", "..#.#.."],
  speed: ["...#...", "..###..", ".#####.", "...#...", ".#.#.#.", "...#...", ".#...#."],
  gap: ["#.#.#.#", "#.#.#.#", "#.#.#.#", "#.#.#.#", "#.#.#.#", ".......", "#######"],
  shield: [".#####.", "#.....#", "#..w..#", "#.www.#", "#..w..#", ".#...#.", "..###.."],
  rock: ["..###..", ".#####.", "##w####", "#######", "#######", ".##.##.", "......."],
  star: ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", "#.....#"],
  clock: [".#####.", "#..w..#", "#..w..#", "#..ww.#", "#.....#", "#.....#", ".#####."],
  eye: ["..###..", ".#...#.", "#..w..#", "#.www.#", "#..w..#", ".#...#.", "..###.."],
  comet: ["......#", "....##.", "..###..", ".####..", "#####..", "####...", ".##...."],
  turret: ["...#...", "...#...", "..###..", ".#####.", "#######", "#.....#", "#######"],
  leaf: [".....##", "...####", "..####.", ".####..", ".###...", "#.#....", "#......"],
  wing: ["#.....#", "##...##", "###.###", "#######", ".#####.", "..###..", "...#..."],
  ring: ["..###..", ".#...#.", "#.....#", "#.....#", "#.....#", ".#...#.", "..###.."],
  spark: ["...#...", "...#...", "..#w#..", "###w###", "..#w#..", "...#...", "...#..."],
  coin: [".#####.", "##www##", "#w###w#", "#w###w#", "#w###w#", "##www##", ".#####."],
  split: ["#..#..#", ".#.#.#.", "..###..", "...#...", "...#...", "...#...", "...#..."],
  twin: [".#...#.", ".#...#.", ".w...w.", "...#...", "..###..", ".##w##.", "##...##"],
  pierce: ["...#...", "..###..", "#######", "...#...", "#######", "...#...", "...#..."],
  plus: ["...#...", "...#...", "...#...", "#######", "...#...", "...#...", "...#..."],
  lock: ["..###..", ".#...#.", ".#...#.", "#######", "###w###", "###w###", "#######"],
  moon: ["..###..", ".##w...", "##w....", "##w....", "##w....", ".##w...", "..###.."],
  web: ["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#..#..#"],
  bug: ["#.....#", ".#####.", "##w#w##", "#######", "#######", ".#####.", "#.#.#.#"],
  fire: ["...#...", "..##...", "..###..", ".##w##.", ".#www#.", "##www##", ".#####."],
  ship: ["...#...", "...#...", "..###..", "..#w#..", ".#####.", "###.###", "#.....#"],
  pad: [".......", ".......", ".......", ".......", "#######", "#wwwww#", "#######"],
  ore: ["..###..", ".#w###.", "##w####", "#######", "####.##", ".#####.", "..###.."],
  nova: ["#..#..#", ".#...#.", "...w...", "#.www.#", "...w...", ".#...#.", "#..#..#"],
  orbit: ["..#....", ".#.....", "#..w..#", "#.www.#", "#..w..#", ".....#.", "....#.."],
  gem: ["...w...", "..w##..", ".w####.", "w######", ".#####.", "..###..", "...#..."],
  warp: ["#.....#", ".#.w.#.", "...w...", "#wwwww#", "...w...", ".#.w.#.", "#.....#"],
  raider: [".......", "..###..", ".#####.", "##w#w##", "#######", "#.#.#.#", "......."],
  anchor: ["...#...", "..#w#..", "...#...", "#######", "...#...", "#..#..#", ".#####."],
  beam: ["...w...", "...w...", "...w...", "#######", "...w...", "...w...", "...w..."],
  burst: ["#..#..#", ".#.#.#.", "..###..", "...w...", "..###..", ".#.#.#.", "#..#..#"],
  arc: ["....##.", "...##..", "..##...", ".#####.", "...##..", "..##...", ".##...."],
};

// 7x7 touchpad slot art for each ability, by ability id (W white, C accent)
const ABILITY_ART = {
  nova:   ["C..W..C", ".C...C.", "...W...", "W.WWW.W", "...W...", ".C...C.", "C..W..C"],
  storm:  ["W..C..W", ".W.C.W.", "..WCW..", "CCCWCCC", "..WCW..", ".W.C.W.", "W..C..W"],
  lance:  ["...W...", "...W...", "...W...", "WWWWWWW", "...W...", "...W...", "...W..."],
  warp:   ["C.....C", ".C.W.C.", "...W...", "CWWWWWC", "...W...", ".C.W.C.", "C.....C"],
  drive:  ["......W", "....WW.", "..WWW..", ".CWWW..", "CCWW...", "CC.....", "C......"],
  arc:    ["....WW.", "...WW..", "..WW...", ".CWWWC.", "...WW..", "..WW...", ".WW...."],
  wing:   ["...W...", "..WWW..", "C.WWW.C", "C..W..C", "CC.W.CC", ".......", "...W..."],   // b83: you and two escorts
  wingPrime: ["...W...", "..WWW..", "C.WWW.C", "C..W..C", "CC.W.CC", ".......", "..CWC.."],   // b91: Nova Prime escorts
  wingPulse: ["...W...", "..WWW..", "C.WWW.C", "C..W..C", "CC.W.CC", ".......", "...C..."],   // b91: Pulse escorts
  decoy:  ["..C.C..", ".C...C.", "C..W..C", "..WWW..", ".WWWWW.", "W..W..W", "...W..."],   // b83: a ship and its flickering ghost
  stasis: [".CCCCC.", "C..W..C", "C..W..C", "C..WWWC", "C.....C", "C.....C", ".CCCCC."],   // b83: a frozen clock
  overdrive: ["W..W..W", "W..W..W", "C..C..C", "W..W..W", "C..C..C", "...W...", "..CWC.."],   // b83: a hail of shots
};

// MISSILE_ART: the signature bolts drawn as missiles, by look name (the "missile" looks in config.js).
// art = the missile drawn nose up, one letter a pixel, colored by cols ("." = empty); a list of drawings
// is played at the look's fps.
const MISSILE_ART = {
  hotRound: {   // COMET Hot Round: a slim white-hot dart
    art: [["..W..", "..W..", ".WWY.", ".WYO.", ".WYO.", ".WYO.", "RWYOR", "R.O.R"]],
    cols: { W: "#ffffff", Y: "#ffe08a", O: "#ff9a3a", R: "#ff4a10" } },
  overRail: {   // WRAITH Overcharged Rail: two long rails with the charge running between them
    art: [["..W..", ".CWC.", ".CWC.", ".C.C.", ".C.C.", ".CWC.", ".CWC.", ".C.C.", ".C.C.", ".CWC.", "BCWCB", "B.C.B"],
          ["..W..", ".CWC.", ".C.C.", ".C.C.", ".CWC.", ".CWC.", ".C.C.", ".C.C.", ".CWC.", ".CWC.", "BC.CB", "B.C.B"],
          ["..W..", ".CWC.", ".C.C.", ".CWC.", ".CWC.", ".C.C.", ".C.C.", ".CWC.", ".CWC.", ".C.C.", "BC.CB", "B.C.B"],
          ["..W..", ".CWC.", ".CWC.", ".CWC.", ".C.C.", ".C.C.", ".CWC.", ".CWC.", ".C.C.", ".C.C.", "BCWCB", "B.C.B"]],
    cols: { W: "#ffffff", C: "#7feaff", B: "#3a8cff" } },
  shell: {   // AEGIS Flak Shell: a fat steel missile, red nose and fins
    art: [["...R...", "..RRr..", "..RRr..", "..WSs..", "..WSs..", "..YYy..", "..WSs..", ".RWSsr.", "RRWSsrr", "R.DDD.r"]],
    cols: { R: "#ff5a3a", r: "#a82818", W: "#f0f4ff", S: "#b0bccc", s: "#6a7688", Y: "#ffd23a", y: "#c88a18", D: "#4a5464" } },
  drill: {   // STARFORGE Core Drill: a turning drill bit on a steel motor
    art: [["...W...", "..WG...", "..GWd..", ".WGdW..", ".GdWGd.", "..SSs..", "..SSs..", ".GSSsG.", ".G.s.G."],
          ["...W...", "...Wd..", "..WGd..", ".GdWG..", ".dWGdW.", "..SSs..", "..SSs..", ".GSSsG.", ".G.s.G."],
          ["...W...", "..dW...", "..WdG..", ".dWGd..", ".WGdWG.", "..SSs..", "..SSs..", ".GSSsG.", ".G.s.G."]],
    cols: { W: "#fffbe0", G: "#ffcf5a", d: "#a8640c", S: "#a8b4c4", s: "#5c6878" } },
  hunterBolt: {   // HARBINGER Hunter Bolt: a forked Harrow seeker with one eye, that blinks
    art: [["V.....v", "VV...vv", "PV...vP", ".VVWvv.", ".PWEWP.", "..VWv..", "..PvP..", ".P.v.P."],
          ["V.....v", "VV...vv", "PV...vP", ".VVEvv.", ".PEWEP.", "..VEv..", "..PvP..", ".P.v.P."]],
    cols: { V: "#f0b0ff", v: "#b060e0", P: "#7030b0", W: "#ffffff", E: "#ff4fd8" } },
};
