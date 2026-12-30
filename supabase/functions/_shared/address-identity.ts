// Search/identity only; preserve original names and addresses for display and storage.
// Standard road forms: https://pe.usps.com/text/pub28/28apc_002.htm
export const ADDRESS_TERMS: Readonly<Record<string, string>> = {
  "alley": "aly",
  "annex": "anx",
  "arcade": "arc",
  "avenue": "ave",
  "bayou": "byu",
  "beach": "bch",
  "bend": "bnd",
  "bluff": "blf",
  "bluffs": "blfs",
  "bottom": "btm",
  "boulevard": "blvd",
  "branch": "br",
  "bridge": "brg",
  "brook": "brk",
  "brooks": "brks",
  "burg": "bg",
  "burgs": "bgs",
  "bypass": "byp",
  "camp": "cp",
  "canyon": "cyn",
  "cape": "cpe",
  "causeway": "cswy",
  "center": "ctr",
  "centers": "ctrs",
  "circle": "cir",
  "circles": "cirs",
  "cliff": "clf",
  "cliffs": "clfs",
  "club": "clb",
  "common": "cmn",
  "commons": "cmns",
  "corner": "cor",
  "corners": "cors",
  "course": "crse",
  "court": "ct",
  "courts": "cts",
  "cove": "cv",
  "coves": "cvs",
  "creek": "crk",
  "crescent": "cres",
  "crest": "crst",
  "crossing": "xing",
  "crossroad": "xrd",
  "crossroads": "xrds",
  "curve": "curv",
  "dale": "dl",
  "dam": "dm",
  "divide": "dv",
  "drive": "dr",
  "drives": "drs",
  "estate": "est",
  "estates": "ests",
  "expressway": "expy",
  "extension": "ext",
  "extensions": "exts",
  "fall": "fall",
  "falls": "fls",
  "ferry": "fry",
  "field": "fld",
  "fields": "flds",
  "flat": "flt",
  "flats": "flts",
  "ford": "frd",
  "fords": "frds",
  "forest": "frst",
  "forge": "frg",
  "forges": "frgs",
  "fork": "frk",
  "forks": "frks",
  "fort": "ft",
  "freeway": "fwy",
  "garden": "gdn",
  "gardens": "gdns",
  "gateway": "gtwy",
  "glen": "gln",
  "glens": "glns",
  "green": "grn",
  "greens": "grns",
  "grove": "grv",
  "groves": "grvs",
  "harbor": "hbr",
  "harbors": "hbrs",
  "haven": "hvn",
  "heights": "hts",
  "highway": "hwy",
  "hill": "hl",
  "hills": "hls",
  "hollow": "holw",
  "inlet": "inlt",
  "island": "is",
  "islands": "iss",
  "isle": "isle",
  "junction": "jct",
  "junctions": "jcts",
  "key": "ky",
  "keys": "kys",
  "knoll": "knl",
  "knolls": "knls",
  "lake": "lk",
  "lakes": "lks",
  "land": "land",
  "landing": "lndg",
  "lane": "ln",
  "light": "lgt",
  "lights": "lgts",
  "loaf": "lf",
  "lock": "lck",
  "locks": "lcks",
  "lodge": "ldg",
  "loop": "loop",
  "mall": "mall",
  "manor": "mnr",
  "manors": "mnrs",
  "meadow": "mdw",
  "meadows": "mdws",
  "mews": "mews",
  "mill": "ml",
  "mills": "mls",
  "mission": "msn",
  "motorway": "mtwy",
  "mount": "mt",
  "mountain": "mtn",
  "mountains": "mtns",
  "neck": "nck",
  "orchard": "orch",
  "oval": "oval",
  "overpass": "opas",
  "park": "park",
  "parkway": "pkwy",
  "pass": "pass",
  "passage": "psge",
  "path": "path",
  "pike": "pike",
  "pine": "pne",
  "pines": "pnes",
  "place": "pl",
  "plain": "pln",
  "plains": "plns",
  "plaza": "plz",
  "point": "pt",
  "points": "pts",
  "port": "prt",
  "ports": "prts",
  "prairie": "pr",
  "radial": "radl",
  "ramp": "ramp",
  "ranch": "rnch",
  "rapid": "rpd",
  "rapids": "rpds",
  "rest": "rst",
  "ridge": "rdg",
  "ridges": "rdgs",
  "river": "riv",
  "road": "rd",
  "roads": "rds",
  "route": "rte",
  "row": "row",
  "rue": "rue",
  "run": "run",
  "shoal": "shl",
  "shoals": "shls",
  "shore": "shr",
  "shores": "shrs",
  "skyway": "skwy",
  "spring": "spg",
  "springs": "spgs",
  "spur": "spur",
  "square": "sq",
  "squares": "sqs",
  "station": "sta",
  "stravenue": "stra",
  "stream": "strm",
  "street": "st",
  "streets": "sts",
  "summit": "smt",
  "terrace": "ter",
  "throughway": "trwy",
  "trace": "trce",
  "track": "trak",
  "trafficway": "trfy",
  "trail": "trl",
  "trailer": "trlr",
  "tunnel": "tunl",
  "turnpike": "tpke",
  "underpass": "upas",
  "union": "un",
  "unions": "uns",
  "valley": "vly",
  "valleys": "vlys",
  "viaduct": "via",
  "view": "vw",
  "views": "vws",
  "village": "vlg",
  "villages": "vlgs",
  "ville": "vl",
  "vista": "vis",
  "walk": "walk",
  "wall": "wall",
  "way": "way",
  "ways": "ways",
  "well": "wl",
  "wells": "wls",
  "av": "ave",
  "aven": "ave",
  "avn": "ave",
  "blv": "blvd",
  "boul": "blvd",
  "centre": "ctr",
  "crcl": "cir",
  "drv": "dr",
  "exp": "expy",
  "express": "expy",
  "frwy": "fwy",
  "hiway": "hwy",
  "highwy": "hwy",
  "pky": "pkwy",
  "parkways": "pkwy",
  "sqr": "sq",
  "str": "st",
  "strt": "st",
  "terr": "ter",
  "trails": "trl",
  "tr": "trl",
  "tpk": "tpke",
  "turnpk": "tpke",
  "north": "n",
  "south": "s",
  "east": "e",
  "west": "w",
  "northeast": "ne",
  "northwest": "nw",
  "southeast": "se",
  "southwest": "sw",
  "suite": "unit",
  "ste": "unit",
  "apartment": "unit",
  "apt": "unit",
  "aly": "aly",
  "anx": "anx",
  "arc": "arc",
  "ave": "ave",
  "byu": "byu",
  "bch": "bch",
  "bnd": "bnd",
  "blf": "blf",
  "blfs": "blfs",
  "btm": "btm",
  "blvd": "blvd",
  "br": "br",
  "brg": "brg",
  "brk": "brk",
  "brks": "brks",
  "bg": "bg",
  "bgs": "bgs",
  "byp": "byp",
  "cp": "cp",
  "cyn": "cyn",
  "cpe": "cpe",
  "cswy": "cswy",
  "ctr": "ctr",
  "ctrs": "ctrs",
  "cir": "cir",
  "cirs": "cirs",
  "clf": "clf",
  "clfs": "clfs",
  "clb": "clb",
  "cmn": "cmn",
  "cmns": "cmns",
  "cor": "cor",
  "cors": "cors",
  "crse": "crse",
  "ct": "ct",
  "cts": "cts",
  "cv": "cv",
  "cvs": "cvs",
  "crk": "crk",
  "cres": "cres",
  "crst": "crst",
  "xing": "xing",
  "xrd": "xrd",
  "xrds": "xrds",
  "curv": "curv",
  "dl": "dl",
  "dm": "dm",
  "dv": "dv",
  "dr": "dr",
  "drs": "drs",
  "est": "est",
  "ests": "ests",
  "expy": "expy",
  "ext": "ext",
  "exts": "exts",
  "fls": "fls",
  "fry": "fry",
  "fld": "fld",
  "flds": "flds",
  "flt": "flt",
  "flts": "flts",
  "frd": "frd",
  "frds": "frds",
  "frst": "frst",
  "frg": "frg",
  "frgs": "frgs",
  "frk": "frk",
  "frks": "frks",
  "ft": "ft",
  "fwy": "fwy",
  "gdn": "gdn",
  "gdns": "gdns",
  "gtwy": "gtwy",
  "gln": "gln",
  "glns": "glns",
  "grn": "grn",
  "grns": "grns",
  "grv": "grv",
  "grvs": "grvs",
  "hbr": "hbr",
  "hbrs": "hbrs",
  "hvn": "hvn",
  "hts": "hts",
  "hwy": "hwy",
  "hl": "hl",
  "hls": "hls",
  "holw": "holw",
  "inlt": "inlt",
  "is": "is",
  "iss": "iss",
  "jct": "jct",
  "jcts": "jcts",
  "ky": "ky",
  "kys": "kys",
  "knl": "knl",
  "knls": "knls",
  "lk": "lk",
  "lks": "lks",
  "lndg": "lndg",
  "ln": "ln",
  "lgt": "lgt",
  "lgts": "lgts",
  "lf": "lf",
  "lck": "lck",
  "lcks": "lcks",
  "ldg": "ldg",
  "mnr": "mnr",
  "mnrs": "mnrs",
  "mdw": "mdw",
  "mdws": "mdws",
  "ml": "ml",
  "mls": "mls",
  "msn": "msn",
  "mtwy": "mtwy",
  "mt": "mt",
  "mtn": "mtn",
  "mtns": "mtns",
  "nck": "nck",
  "orch": "orch",
  "opas": "opas",
  "pkwy": "pkwy",
  "psge": "psge",
  "pne": "pne",
  "pnes": "pnes",
  "pl": "pl",
  "pln": "pln",
  "plns": "plns",
  "plz": "plz",
  "pt": "pt",
  "pts": "pts",
  "prt": "prt",
  "prts": "prts",
  "pr": "pr",
  "radl": "radl",
  "rnch": "rnch",
  "rpd": "rpd",
  "rpds": "rpds",
  "rst": "rst",
  "rdg": "rdg",
  "rdgs": "rdgs",
  "riv": "riv",
  "rd": "rd",
  "rds": "rds",
  "rte": "rte",
  "shl": "shl",
  "shls": "shls",
  "shr": "shr",
  "shrs": "shrs",
  "skwy": "skwy",
  "spg": "spg",
  "spgs": "spgs",
  "sq": "sq",
  "sqs": "sqs",
  "sta": "sta",
  "stra": "stra",
  "strm": "strm",
  "st": "st",
  "sts": "sts",
  "smt": "smt",
  "ter": "ter",
  "trwy": "trwy",
  "trce": "trce",
  "trak": "trak",
  "trfy": "trfy",
  "trl": "trl",
  "trlr": "trlr",
  "tunl": "tunl",
  "tpke": "tpke",
  "upas": "upas",
  "un": "un",
  "uns": "uns",
  "vly": "vly",
  "vlys": "vlys",
  "via": "via",
  "vw": "vw",
  "vws": "vws",
  "vlg": "vlg",
  "vlgs": "vlgs",
  "vl": "vl",
  "vis": "vis",
  "wl": "wl",
  "wls": "wls",
  "n": "n",
  "s": "s",
  "e": "e",
  "w": "w",
  "ne": "ne",
  "nw": "nw",
  "se": "se",
  "sw": "sw",
  "unit": "unit"
};


const NUMBERED_STREET_ORDINALS: Record<string, string> = {
  first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th",
  sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th",
  eleventh: "11th", twelfth: "12th", thirteenth: "13th", fourteenth: "14th",
  fifteenth: "15th", sixteenth: "16th", seventeenth: "17th",
  eighteenth: "18th", nineteenth: "19th", twentieth: "20th",
};

const numberedStreetPattern = /^(\d+[a-z]?\s+(?:(?:n|s|e|w|ne|nw|se|sw|north|south|east|west|northeast|northwest|southeast|southwest)\s+)?)([a-z]+|\d+(?:st|nd|rd|th))(?=\s+(?:ave(?:nue)?|st(?:reet)?|rd|road|dr(?:ive)?|blvd|boulevard|ln|lane|ct|court|cir(?:cle)?|pl(?:ace)?|ter(?:race)?|way|pkwy|parkway|trl|trail)\b)/i;

export function cleanLocationSearchQuery(value: string): string {
  const query = value.trim();
  const search = /^\d+[a-z]?\s/i.test(query)
    ? query.replace(/,\s*(?:ofc\.?|office)(?=\s*(?:,|$))/gi, "") : query;
  return search
    .replace(/^(\d+[a-z]?\s+)(\d+)(rd|road|st|street|ave|avenue|ln|lane|dr|drive|ct|court)\b/i,
      (match, house: string, road: string, type: string) => {
        const last = Number(road.at(-1));
        const teens = Number(road.slice(-2)) >= 11 && Number(road.slice(-2)) <= 13;
        if (!teens && ((last === 1 && /^st$/i.test(type)) || (last === 3 && /^rd$/i.test(type)))) return match;
        return `${house}${road} ${type}`;
      })
    .replace(/(?:\s*,\s*)+/g, ", ")
    .replace(/^, |, $/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function alternateNumberedStreet(value: string): string {
  return value.replace(numberedStreetPattern, (match, prefix: string, token: string) => {
    const word = token.toLowerCase();
    const alternate = Object.hasOwn(NUMBERED_STREET_ORDINALS, word)
      ? NUMBERED_STREET_ORDINALS[word]
      : Object.keys(NUMBERED_STREET_ORDINALS).find(key => NUMBERED_STREET_ORDINALS[key] === word);
    return alternate ? prefix + alternate : match;
  });
}

// Identity/search keys only. Never replace the original display or stored address.
export function normalizeAddressText(value: string): string {
  return value.replace(/[¼½¾]/g, part => ({ "¼": " 1/4", "½": " 1/2", "¾": " 3/4" })[part]!)
    .normalize("NFKC").toLowerCase().replace(/⁄/g, "/")
    .replace(/#/g, " unit ").replace(/[^a-z0-9/]+/g, " ").trim()
    .split(/\s+/).map(word => ADDRESS_TERMS[word] ?? word).join(" ")
    .replace(/^(\d+[a-z]? (?:(?:n|s|e|w|ne|nw|se|sw) )?)([a-z]+)(?= (?:ave|st|rd|dr|blvd|ln|ct|cir|pl|ter|way|pkwy|trl)\b)/,
      (match, prefix: string, word: string) => Object.hasOwn(NUMBERED_STREET_ORDINALS, word)
        ? prefix + NUMBERED_STREET_ORDINALS[word] : match);
}
// Only an explicit Interstate business loop can use BL. Keeping BL attached to
// the number prevents a missing road suffix from matching the main Interstate.
// Leave the house, direction and any suite exactly as supplied for lookup.
export function interstateLoopStreet(street: string): string {
  return street.replace(
    /^(\d+[a-z]?\s+(?:(?:north|south|east|west|n|s|e|w|ne|nw|se|sw)\s+)?)(?:i\s*-?\s*|interstate\s+)(\d{1,3})(?:[\s-]*bl|\s+business\s+loop)\b/i,
    "$1I-$2BL",
  );
}

export function normalizeStreet(value: string): string {
  const street = value.trim();
  const unit = street.match(/^(?:unit|suite|ste|apt|apartment|#)\.?\s*([a-z0-9-]+)\s*,?\s*(?=\d)/i);
  const line = unit ? `${street.slice(unit[0].length)} unit ${unit[1]}` : street;
  const normalized = normalizeAddressText(interstateLoopStreet(line));
  const words = normalized.split(" ");
  const last = words.at(-1) ?? "";
  const before = words.at(-2) ?? "";
  // Legacy saved addresses use "152 Society Dr A". Only infer a single-letter
  // unit after a recognized road term; never reinterpret directions or road numbers.
  if (words.length >= 4 && !normalized.includes(" unit ") && /^\d/.test(normalized) &&
    !/\b(?:county|state|us) (?:rd|hwy|rte) [a-z]$/.test(normalized) &&
    /^[a-z]$/.test(last) && !/^[nsew]$/.test(last) &&
    ADDRESS_TERMS[before] && !["n", "s", "e", "w", "ne", "nw", "se", "sw", "unit"].includes(before)) {
    return `${words.slice(0, -1).join(" ")} unit ${last}`;
  }
  return normalized;
}

// Discovery only. Compare every hit against the original street before using it.
// Callers pass the street line without locality or unit.
export function directionalSearchStreet(street: string): string {
  const base = normalizeAddressText(street);
  const words = base.split(" ");
  const direction = /^(?:n|s|e|w|ne|nw|se|sw)$/;
  if (!/^\d/.test(words[0]) || words.length < 3) return base;
  const last = words.at(-1)!;
  const type = words.at(-2)!;
  if (words.length >= 4 && direction.test(last) && ADDRESS_TERMS[type] &&
      !direction.test(type) && type !== "unit") {
    words.pop();
  } else if (direction.test(words[1])) {
    words.splice(1, 1);
  }
  return words.join(" ");
}

// Review evidence only. Never use this to merge stops or pick a destination.
export function streetTypeParts(value: string) {
  const [street, ...units] = normalizeStreet(value).split(" unit ");
  const words = street.split(" ");
  const type = words.pop() ?? "";
  // Many postal terms (Club, Park, Mountain) are also ordinary name fragments.
  if (words.length < 2 || !/^\d/.test(words[0]) ||
      !/^(st|ave|dr|rd|way|blvd|ln|ct|cir|pl|pkwy|trl|ter)$/.test(type)) return;
  return { base: words.join(" "), type, unit: units.join(" unit ") };
}

export function differsOnlyByStreetType(a: string, b: string): boolean {
  const left = streetTypeParts(a), right = streetTypeParts(b);
  return !!left && !!right && left.type !== right.type &&
    left.base === right.base && left.unit === right.unit;
}

// One insertion/deletion/substitution or adjacent transposition, for words only.
export function slightWordTypo(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || !/^[a-z]+$/.test(a + b) || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export function sameStreetAddress(a: string, b: string, allowTypo = false): boolean {
  const parts = (value: string) => {
    const [street, ...unit] = normalizeStreet(value).split(" unit ");
    return { words: street.split(" "), unit: unit.join(" unit ") };
  };
  const left = parts(a), right = parts(b);
  // Omitted units are normal on manifests; contradictory explicit units are not.
  if (left.unit && right.unit && left.unit !== right.unit) return false;
  if (left.words.length !== right.words.length) return false;
  let typos = 0;
  return left.words.every((word, index) => {
    const other = right.words[index];
    if (word === other) return true;
    // House numbers, directions and recognized road types must agree exactly.
    return allowTypo && index > 0 && !ADDRESS_TERMS[word] && !ADDRESS_TERMS[other] &&
      slightWordTypo(word, other) && ++typos <= 1;
  });
}

// Strip only one trailing type, preserving the whole shorter name (Elk Ridge).
// Do not reinterpret a different explicit type, direction or suite as missing.
export function omittedStreetType(a: string, b: string): boolean {
  function matches(longer: string, shorter: string) {
    const parts = streetTypeParts(longer);
    if (!parts || streetTypeParts(shorter)) return false;
    const [base, ...unit] = normalizeStreet(shorter).split(" unit ");
    return parts.base === base && parts.unit === unit.join(" unit ");
  }
  return matches(a, b) || matches(b, a);
}

// Review only. A compass moved across a street name can denote a different
// road. Require the complete numbered street, road type and suite to agree.
export function streetDirectionChange(a: string, b: string) {
  function parse(value: string) {
    const [line, ...units] = normalizeStreet(value).split(" unit ");
    const words = line.split(" ");
    const compass = /^(?:n|s|e|w|ne|nw|se|sw)$/;
    const first = compass.test(words[1] ?? "");
    const last = compass.test(words.at(-1) ?? "");
    if (first && last) return;
    const direction = first ? words.splice(1, 1)[0] : last ? words.pop() : "";
    const base = words.join(" ");
    if (words.length < 3 || !streetTypeParts(base)) return;
    return { base, direction, first, unit: units.join(" unit ") };
  }
  const left = parse(a), right = parse(b);
  if (!left || !right || left.base !== right.base || left.unit !== right.unit) return;
  if (!left.direction && right.direction) return "added";
  if (left.direction && !right.direction) return "missing";
  if (left.direction !== right.direction) return "different";
  if (left.first !== right.first) return "moved";
}

// Candidate identity only. Precision and locality are checked separately.
export function sameGeocodedStreet(a: string, b: string): boolean {
  const change = streetDirectionChange(a, b);
  if (change) return change !== "different";
  if (sameStreetAddress(a, b, true) || omittedStreetType(a, b)) return true;
  const split = (value: string) => {
    // A numbered road can be labeled 39.00 RD or 3900 ROAD by different maps.
    const street = value.replace(
      /^(\s*\d+[a-z]?\s+(?:(?:north|south|east|west|n|s|e|w)\s+)?)(\d+)\.00(?=\s+(?:rd|road)\b)/i,
      (_, prefix, number) => `${prefix}${number}00`,
    );
    const [base, ...unit] = normalizeStreet(street).split(" unit ");
    const words = base.split(" ");
    const direction = /^[nsew]$|^(?:ne|nw|se|sw)$/;
    const dir = direction.test(words[1] ?? "") ? words.splice(1, 1)[0] : "";
    const last = words.at(-1)!;
    const suffix = words.length > 2 && !!ADDRESS_TERMS[last] ? words.pop()! : "";
    // Only normalize a standalone ordinal street name, never a house number or unit.
    if (words.length === 2 && /^\d/.test(words[0]) && Object.hasOwn(NUMBERED_STREET_ORDINALS, words[1])) {
      words[1] = NUMBERED_STREET_ORDINALS[words[1]];
    }
    return { words, unit: unit.join(" unit "), dir, suffix };
  };
  const left = split(a), right = split(b);
  if (left.dir && right.dir && left.dir !== right.dir) return false;
  if (left.suffix && right.suffix && left.suffix !== right.suffix) return false;
  if (left.unit && right.unit && left.unit !== right.unit) return false;
  if (left.words.length !== right.words.length) return false;
  let typos = 0;
  return left.words.every((word, index) => word === right.words[index] ||
    (index > 0 && slightWordTypo(word, right.words[index]) && ++typos <= 1));
}

// Shared discovery policy. This deliberately supplies a review reason, never
// permission to link a stop, combine shipments or replace a destination.
type Delivery = { street: string; city: string; region: string; postal: string };
function reviewParts(street: string) {
  const [line, ...units] = normalizeStreet(street).split(" unit ");
  const parts = streetTypeParts(street);
  const [house, ...words] = (parts?.base ?? line).split(" ");
  const direction = /^(n|s|e|w|ne|nw|se|sw)$/;
  const before = words.length > 1 && direction.test(words[0]) ? words.shift() : "";
  const after = words.length > 1 && direction.test(words[words.length - 1]) ? words.pop() : "";
  return { house, words, direction: before || after, type: parts?.type, unit: units.join(" unit ") };
}

export function savedAddressReview(input: Delivery, saved: Delivery, sameBusiness = false) {
  if (input.region && input.region !== saved.region) return;
  const town = (s: string) => normalizeAddressText(s).replace(/\bmtn\b/g, "mountain");
  const cityDiff = !!input.city && town(input.city) !== town(saved.city);
  const zipDiff = !!input.postal && !!saved.postal && input.postal !== saved.postal;
  if (cityDiff && !(input.postal && input.postal === saved.postal)) return;
  const a = reviewParts(input.street), b = reviewParts(saved.street);
  if (!/^\d/.test(a.house) || a.house !== b.house || !a.words.length ||
      (a.unit && b.unit && a.unit !== b.unit) ||
      (a.direction && b.direction && a.direction !== b.direction)) return;
  const changes: string[] = [];
  if (a.words.join(" ") !== b.words.join(" ")) {
    const typo = a.words.length === b.words.length &&
      a.words.filter((word,i) => word !== b.words[i]).length === 1 &&
      a.words.every((word,i) => slightWordTypo(word, b.words[i]));
    const shorter = a.words.length < b.words.length ? a.words : b.words;
    const longer = shorter === a.words ? b.words : a.words;
    const extension = sameBusiness && a.words[0].length >= 4 &&
      shorter.every((word,i) => word === longer[i]) &&
      Math.abs(a.words.length - b.words.length) === 1 &&
      ![...a.words,...b.words].some(word => /\d/.test(word));
    if (!typo && !extension) return;
    changes.push("street name");
  }
  if (a.type !== b.type) changes.push("street type");
  if (a.direction !== b.direction) changes.push("direction");
  if (a.unit !== b.unit) changes.push("unit");
  if (cityDiff) changes.push("city");
  if (zipDiff) changes.push("ZIP");
  return changes.length ? changes.join(", ") : undefined;
}
