/**
 * Single source for the German seed exercise names.
 * Pattern: "Übung [Variante] (Gerät)" – the movement comes first, so related
 * exercises sort together; equipment only where variants exist.
 * Established gym terms without a common German word stay (Hip Thrust, Face Pull, …).
 *
 * `legacy` is the previous seed name: rows that still carry it are renamed
 * (DB migration, backup restore); names the user changed are left untouched.
 * Legacy names also keep matching FitNotes CSV imports.
 */
export const SEED_EXERCISE_NAMES: Record<string, { name: string; legacy: string }> = {
  'ex-barbell-back-squat': { name: 'Kniebeuge (Langhantel)', legacy: 'Langhantel-Kniebeuge (Back Squat)' },
  'ex-chest-press-machine': { name: 'Brustpresse (Maschine)', legacy: 'Brustpresse Maschine' },
  'ex-pullup-warmup': { name: 'Klimmzug zum Aufwärmen', legacy: 'Pull Up (Aufwärmen)' },
  'ex-one-arm-pullup': { name: 'Klimmzug einarmig', legacy: 'One Arm Pullup' },
  'ex-overhead-press': { name: 'Schulterdrücken stehend (Langhantel)', legacy: 'Overhead Press' },
  'ex-lat-pulldown': { name: 'Latzug', legacy: 'Lat Pulldown' },
  'ex-db-hammer-curl': { name: 'Hammercurl (Kurzhantel)', legacy: 'Dumbbell Hammer Curl' },
  'ex-lateral-cable-raise': { name: 'Seitheben (Kabel)', legacy: 'Lateral Cable Raise' },
  'ex-pallof-press': { name: 'Pallof Press (Kabel)', legacy: 'Pallof Press' },
  'ex-crunch-machine': { name: 'Crunch (Maschine)', legacy: 'Crunch Machine' },
  'ex-romanian-deadlift': { name: 'Rumänisches Kreuzheben (Langhantel)', legacy: 'Romanian Deadlift' },
  'ex-leg-press': { name: 'Beinpresse', legacy: 'Leg Press' },
  'ex-seated-leg-curl': { name: 'Beincurl sitzend', legacy: 'Seated Leg Curl Machine' },
  'ex-standing-calf-raise': { name: 'Wadenheben stehend', legacy: 'Standing Calf Raise Machine' },
  'ex-leg-extension': { name: 'Beinstrecker', legacy: 'Leg Extension Machine' },
  'ex-adductors': { name: 'Adduktoren (Maschine)', legacy: 'Adduktoren' },
  'ex-abductors': { name: 'Abduktoren (Maschine)', legacy: 'Abduktoren' },
  'ex-lying-leg-curl': { name: 'Beincurl liegend', legacy: 'Lying Leg Curl Machine' },
  'ex-seated-machine-fly': { name: 'Butterfly (Maschine)', legacy: 'Seated Machine Fly' },
  'ex-seated-cable-row': { name: 'Rudern sitzend (Kabel)', legacy: 'Seated Cable Row' },
  'ex-rope-pushdown': { name: 'Trizepsdrücken (Seil)', legacy: 'Rope Push Down' },
  'ex-wide-pullup': { name: 'Klimmzug weit', legacy: 'Wide pull up' },
  'ex-single-arm-face-pull': { name: 'Face Pull einarmig (Kabel)', legacy: 'Single-Arm Face Pull' },
  'ex-incline-chest-press-machine': { name: 'Schrägbank-Brustpresse (Maschine)', legacy: 'Schrägbank-Brustpresse Maschine' },
  'ex-barbell-bench-press': { name: 'Bankdrücken (Langhantel)', legacy: 'Langhantel-Bankdrücken' },
  'ex-db-incline-press': { name: 'Schrägbankdrücken (Kurzhantel)', legacy: 'Kurzhantel-Schrägbankdrücken' },
  'ex-cable-fly': { name: 'Butterfly (Kabel)', legacy: 'Kabelzug Flys' },
  'ex-shoulder-press-machine': { name: 'Schulterpresse (Maschine)', legacy: 'Schulterpresse Maschine' },
  'ex-db-shoulder-press': { name: 'Schulterdrücken (Kurzhantel)', legacy: 'Kurzhantel-Schulterdrücken' },
  'ex-chest-supported-row': { name: 'Rudern brustgestützt (Maschine)', legacy: 'Brustgestütztes Rudern Maschine' },
  'ex-tbar-row': { name: 'T-Bar-Rudern brustgestützt', legacy: 'T-Bar Rudern (brustgestützt)' },
  'ex-barbell-row': { name: 'Rudern vorgebeugt (Langhantel)', legacy: 'Langhantel-Rudern vorgebeugt' },
  'ex-single-arm-db-row': { name: 'Rudern einarmig (Kurzhantel)', legacy: 'Einarmiges Kurzhantel-Rudern' },
  'ex-neutral-lat-pulldown': { name: 'Latzug eng (Neutralgriff)', legacy: 'Latzug Eng (Neutralgriff)' },
  'ex-assisted-pullup': { name: 'Klimmzug unterstützt (Maschine)', legacy: 'Klimmzug Maschine (unterstützt)' },
  'ex-high-row-machine': { name: 'Rudern von oben (Maschine)', legacy: 'High Row Maschine' },
  'ex-hack-squat': { name: 'Hackenschmidt-Kniebeuge (Maschine)', legacy: 'Hack Squat Maschine' },
  'ex-pendulum-squat': { name: 'Pendel-Kniebeuge (Maschine)', legacy: 'Pendulum Squat' },
  'ex-bulgarian-split-squat': { name: 'Bulgarische Kniebeuge', legacy: 'Bulgarian Split Squat' },
  'ex-goblet-squat': { name: 'Goblet-Kniebeuge (Kurzhantel)', legacy: 'Goblet Squat' },
  'ex-back-extension-45': { name: 'Rückenstrecken 45°', legacy: '45° Back Extension (Glute/Hamstring)' },
  'ex-db-rdl': { name: 'Rumänisches Kreuzheben (Kurzhantel)', legacy: 'Kurzhantel Romanian Deadlift' },
  'ex-cable-pull-through': { name: 'Pull-Through (Kabel)', legacy: 'Kabelzug Pull-Through' },
  'ex-seated-calf-raise': { name: 'Wadenheben sitzend', legacy: 'Sitzendes Wadenheben' },
  'ex-ez-bar-curl': { name: 'Bizepscurl (SZ-Stange)', legacy: 'SZ-Stangen Bizepscurl' },
  'ex-preacher-curl-machine': { name: 'Scottcurl (Maschine)', legacy: 'Preacher Curl Maschine' },
  'ex-cable-bicep-curl': { name: 'Bizepscurl (Kabel)', legacy: 'Kabelzug Bizepscurl' },
  'ex-overhead-cable-triceps': { name: 'Trizepsstrecken über Kopf (Kabel)', legacy: 'Überkopf Trizepsstrecken am Kabel' },
  'ex-triceps-dip-machine': { name: 'Trizeps-Dips (Maschine)', legacy: 'Trizeps-Dip Maschine' },
  'ex-db-lateral-raise': { name: 'Seitheben (Kurzhantel)', legacy: 'Kurzhantel Seitheben' },
  'ex-lateral-raise-machine': { name: 'Seitheben (Maschine)', legacy: 'Seitheben Maschine' },
  'ex-reverse-pec-deck': { name: 'Reverse Butterfly (Maschine)', legacy: 'Reverse Butterfly (Rear Delt)' },
  'ex-hanging-leg-raise': { name: 'Beinheben hängend', legacy: 'Hängendes Beinheben' },
  'ex-cable-crunch': { name: 'Crunch kniend (Kabel)', legacy: 'Kabelzug Crunches (kniend)' },
  'ex-ab-wheel': { name: 'Bauchroller', legacy: 'Ab-Wheel Rollout' },
};

/** Current German name for a seed exercise that still carries its legacy name; otherwise unchanged. */
export function migrateSeedExerciseName(id: string, name: string): string {
  const entry = SEED_EXERCISE_NAMES[id];
  return entry && entry.legacy === name ? entry.name : name;
}
