export const TOTAL_CAMPAIGN_LEVELS = 100;
export const CLUE_INTERVAL = 10;

export const CAMPAIGN_STAGES = [
  { stage: 1, sectorId: 'malabar', sectorLabel: 'MALABAR', startWave: 1, endWave: 10 },
  { stage: 2, sectorId: 'sahara', sectorLabel: 'SAHARA', startWave: 11, endWave: 20 },
  { stage: 3, sectorId: 'tokyo', sectorLabel: 'NEO-TOKYO', startWave: 21, endWave: 30 },
  { stage: 4, sectorId: 'russia', sectorLabel: 'RUSSIA PRISON', startWave: 31, endWave: 40 },
  { stage: 5, sectorId: 'arctic', sectorLabel: 'ARCTIC', startWave: 41, endWave: 50 },
  { stage: 6, sectorId: 'malabar', sectorLabel: 'MALABAR BREACH II', startWave: 51, endWave: 60 },
  { stage: 7, sectorId: 'sahara', sectorLabel: 'SAHARA BREACH II', startWave: 61, endWave: 70 },
  { stage: 8, sectorId: 'tokyo', sectorLabel: 'NEO-TOKYO BREACH II', startWave: 71, endWave: 80 },
  { stage: 9, sectorId: 'russia', sectorLabel: 'RUSSIA PRISON II', startWave: 81, endWave: 90 },
  { stage: 10, sectorId: 'arctic', sectorLabel: 'ARCTIC BREACH II', startWave: 91, endWave: 100 },
];

export const LAB_CLUES = [
  {
    clueNumber: 1,
    requiredLevel: 10,
    sectorId: 'malabar',
    sectorTag: 'MALABAR · WAVES 1–10',
    code: 'CIPHER 01/10',
    reverseText: '..ORRE :N-00.01 // ZERO SI TON ZERO — TAHT EES OT NEHT PILL',
    decodedText: 'FLIP THEN TO SEE THAT — ZERO NOT IS ZERO // 10.00-N :ERRO..',
    riddle: 'Recovered from Malabar scrap comms: false equator telemetry hides a pole-reversed coordinate. Look where the thermal scale turns minus.',
  },
  {
    clueNumber: 2,
    requiredLevel: 20,
    sectorId: 'sahara',
    sectorTag: 'SAHARA · WAVES 11–20',
    code: 'CIPHER 02/10',
    reverseText: '..ENON SLLAF DNAS EREHW — 31 :SOWT EVIL SLATIV',
    decodedText: 'VITALS LIVE TWO: 13 — WHERE SAND FALLS NONE..',
    riddle: 'Decrypted beneath Sahara dunes: two shared DNA heartbeats pulse in chamber 13 where drought is frozen white, not golden.',
  },
  {
    clueNumber: 3,
    requiredLevel: 30,
    sectorId: 'tokyo',
    sectorTag: 'NEO-TOKYO · WAVES 21–30',
    code: 'CIPHER 03/10',
    reverseText: '..SSAPMOC RUOY MORF 081 TCARTBUS — NWOD EDISPU',
    decodedText: 'UPSIDE DOWN — SUBTRACT 180 FROM YOUR COMPASS..',
    riddle: 'Neo-Tokyo mirror screens bounced a twisted signal: spin every bearing 180 degrees away from northern neon towers.',
  },
  {
    clueNumber: 4,
    requiredLevel: 40,
    sectorId: 'russia',
    sectorTag: 'RUSSIA PRISON · WAVES 31–40',
    code: 'CIPHER 04/10',
    reverseText: '..ECROF ON // S-64.87 TON N — SLLAW DOOLB NI HCTAER',
    decodedText: 'BREACH IN BLOOD WALLS — N NOT 78.46-S // NO FORCE..',
    riddle: 'Carved into Russian cell bars beside skulls: "I swore north was home—invert N to S and follow 78.46."',
  },
  {
    clueNumber: 5,
    requiredLevel: 50,
    sectorId: 'arctic',
    sectorTag: 'ARCTIC · WAVES 41–50',
    code: 'CIPHER 05/10',
    reverseText: '..ELOP GNORW EHT DEZORF UOY — YOCED SI W 27.15',
    decodedText: '51.72 W IS DECOY — YOU FROZE THE WRONG POLE..',
    riddle: 'Arctic telemetry was a bait beacon! Two ends of Earth wear white ice—only the bottom crown swallowed Lab 13.',
  },
  {
    clueNumber: 6,
    requiredLevel: 60,
    sectorId: 'malabar',
    sectorTag: 'MALABAR II · WAVES 51–60',
    code: 'CIPHER 06/10',
    reverseText: '..13 REBMUN DEKCOL — 38.601 E :NOGILATROPNI',
    decodedText: 'INPORTATION: E 106.83 — LOCKED NUMBER 31..',
    riddle: 'Trapped 13 years behind bunker steel—flip 31 backward to unlock the vault key and pair it with 106.83 East.',
  },
  {
    clueNumber: 7,
    requiredLevel: 70,
    sectorId: 'sahara',
    sectorTag: 'SAHARA II · WAVES 61–70',
    code: 'CIPHER 07/10',
    reverseText: '..NOITCARTXE ON — TCAF HTRAE-NON // KOTSO-V',
    decodedText: 'V-OSTOK // NON-EARTH PACT — NO EXTRACTION..',
    riddle: 'Vostok ice drills pierced a Non-Earth vault older than the blackout. Whoever enters triggers terminal lockdown.',
  },
  {
    clueNumber: 8,
    requiredLevel: 80,
    sectorId: 'tokyo',
    sectorTag: 'NEO-TOKYO II · WAVES 71–80',
    code: 'CIPHER 08/10',
    reverseText: '..REHTOM & DLIHC // STCEJBUS OWT — ROSNEPSID',
    decodedText: 'DISPENSOR — TWO SUBJECTS // CHILD & MOTHER..',
    riddle: 'Your sister’s cryo-tag and her son’s pod id flicker under zero-extraction red lights. One Guardian holds the override core.',
  },
  {
    clueNumber: 9,
    requiredLevel: 90,
    sectorId: 'russia',
    sectorTag: 'RUSSIA II · WAVES 81–90',
    code: 'CIPHER 09/10',
    reverseText: '..ENOZ EDICIUS // NOITCURTSED-FLES :NEKAWABUOY',
    decodedText: 'YOU AWAKEN: SELF-DESTRUCTION // SUICIDE ZONE..',
    riddle: 'Ten final waves stand in your way. Crossing that threshold leaves zero safe extraction—only rescue or ashes.',
  },
  {
    clueNumber: 10,
    requiredLevel: 100,
    sectorTag: 'ARCTIC II · WAVES 91–100',
    code: 'CIPHER 10/10 // SEAL BROKEN',
    reverseText: '31-BAL EDICIUS :ACITCRATNA — E38.601 S64.87',
    decodedText: '78.46S 106.83E — ANTARCTICA: SUICIDE LAB-13',
    riddle: 'ALL 10 TRICKY CLUES ALIGNED! Antarctica: Secret Bio-Lab 13 is revealed on the Earth Globe — deploy for the final Suicide Rescue!',
  },
];

export function getActiveCampaignStage(campaignLevel = 0) {
  const lvl = Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS, Number(campaignLevel || 0)));
  if (lvl >= TOTAL_CAMPAIGN_LEVELS) {
    return {
      stage: 11,
      sectorId: 'antarctica',
      sectorLabel: 'ANTARCTICA LAB 13 (SUICIDE MISSION)',
      startWave: 1,
      endWave: 3,
      complete: true,
    };
  }
  const idx = Math.min(CAMPAIGN_STAGES.length - 1, Math.floor(lvl / CLUE_INTERVAL));
  return { ...CAMPAIGN_STAGES[idx], complete: false };
}

export function getNextStageAfter(clearedLevel) {
  const idx = Math.floor(Number(clearedLevel || 0) / CLUE_INTERVAL);
  if (idx >= CAMPAIGN_STAGES.length) {
    return {
      stage: 11,
      sectorId: 'antarctica',
      sectorLabel: 'ANTARCTICA: SECRET BIO-LAB 13',
      startWave: 1,
      endWave: 3,
      isSuicideFinal: true,
    };
  }
  return { ...CAMPAIGN_STAGES[idx], isSuicideFinal: false };
}

export function getUnlockedClues(campaignLevel = 0) {
  const lvl = Number(campaignLevel || 0);
  return LAB_CLUES.filter((c) => lvl >= c.requiredLevel);
}

export function getClueForClearedLevel(clearedLevel) {
  const lvl = Number(clearedLevel || 0);
  if (lvl < 10 || lvl > TOTAL_CAMPAIGN_LEVELS || lvl % CLUE_INTERVAL !== 0) return null;
  return LAB_CLUES.find((c) => c.requiredLevel === lvl) || null;
}
