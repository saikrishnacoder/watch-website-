import type { Product, WatchDesign } from "../config/types";

/**
 * Single source of truth for the maison's watches, collections and editorial.
 *
 * A watch never states its own collection: the collection is read from its
 * reference (H.08.36.EN → Heritage, H.12.34.RG → Imperial), and the calibre
 * printed on the spec sheet comes from that same collection definition.
 * A reference pointing at no collection throws at import, so a watch can no
 * longer sit in a line whose calibre it does not carry.
 */

export type CollectionId = "heritage" | "chronograph" | "diver" | "imperial" | "meridian";

export type Collection = {
  id: CollectionId;
  slug: CollectionId;
  name: string;
  calibre: string;
  referencePrefix: string;
  tagline: string;
  description: string;
  image: string;
};

export type CollectionLine = Collection;

/**
 * The maison's image set, served from `public/generated/`.
 *
 * These are art-directed placeholders shot for the reference Horizon 34 until
 * each watch has its own photography; `src/data/gallery.ts` pairs them with the
 * views a product page needs. Keys map to the nearest-natured plate so every
 * card, chapter and teaser still shows a real image.
 */
export const photos = {
  ivory: "/generated/dial-three.jpg",
  gold: "/generated/dial-three.jpg",
  black: "/generated/strap-detail.jpg",
  luxury: "/generated/extreme-calibre.jpg",
  side: "/generated/case-profile.jpg",
  sport: "/generated/strap-detail.jpg",
  wrist: "/generated/low-wrist.jpg",
  bench: "/generated/atelier-bench.jpg",
  movement: "/generated/extreme-calibre.jpg",
  classic: "/generated/case-profile.jpg",
  silver: "/generated/strap-detail.jpg",
  cinematic: "/generated/atelier-bench.jpg",
  journalMeridian: "/generated/journal-meridian.jpg",
  journalColumnWheel: "/generated/journal-column.jpg",
  journalEnamel: "/generated/journal-enamel.jpg",
  journalGold: "/generated/journal-gold.jpg",
};

export type WatchInput = Omit<Product, "specGroups" | "collection" | "collectionSlug"> & {
  specGroups?: Product["specGroups"];
};

export function collectionForReference(reference: string): Collection {
  const match = /^H\.(\d{2})/.exec(reference);
  const collection = match
    ? collectionLines.find((line) => line.referencePrefix === `H.${match[1]}`)
    : undefined;
  if (!collection) {
    throw new Error(`Reference ${reference} belongs to no collection: add its line in src/data/maison.ts`);
  }
  return collection;
}

export function watch(data: WatchInput): Product {
  const collection = collectionForReference(data.reference);
  if (!data.movement.startsWith(collection.calibre)) {
    throw new Error(
      `${data.slug} (${data.reference}) is filed under ${collection.name} but its movement "${data.movement}" is not a ${collection.calibre} calibre`,
    );
  }
  const specGroups = data.specGroups ?? [
    {
      title: "Movement",
      rows: [
        { label: "Calibre", value: data.movement },
        { label: "Type", value: data.movementType },
        { label: "Power reserve", value: `${data.powerReserve} hours` },
      ],
    },
    {
      title: "Case",
      rows: [
        { label: "Material", value: data.material },
        { label: "Diameter", value: `${data.diameter} mm` },
        { label: "Thickness", value: `${data.thickness} mm` },
        { label: "Crystal", value: data.crystal },
        { label: "Water resistance", value: `${data.waterResistance} metres` },
      ],
    },
    {
      title: "Bracelet",
      rows: [{ label: "Bracelet / strap", value: data.bracelet }],
    },
  ];
  return {
    ...data,
    collection: collection.name,
    collectionSlug: collection.slug,
    specGroups,
  };
}

const steelChrono: WatchDesign = {
  caseMetal: "steel",
  dial: "#f3ead8",
  dialText: "#1a1814",
  markers: "baton",
  hands: "dauphine",
  bezel: "none",
  strap: "leather",
  strapColor: "#2a1f18",
  chronograph: true,
  dateWindow: true,
};

export const collectionLines: Collection[] = [
  {
    id: "heritage",
    slug: "heritage",
    name: "Heritage",
    calibre: "H-08",
    referencePrefix: "H.08",
    tagline: "The origin line",
    description:
      "Enamel dials, railroad minutes and extra-thin calibres — the watches that started the maison, re-proportioned for today.",
    image: photos.classic,
  },
  {
    id: "chronograph",
    slug: "chronograph",
    name: "Chronograph",
    calibre: "H-72",
    referencePrefix: "H.72",
    tagline: "Time, measured twice",
    description:
      "Column-wheel chronographs with three registers, tachymeter scales and the 10:10 pose the atelier still draws by hand.",
    image: photos.ivory,
  },
  {
    id: "diver",
    slug: "diver",
    name: "Diver",
    calibre: "H-90",
    referencePrefix: "H.90",
    tagline: "Built for depth",
    description:
      "Ceramic bezels, helium-ready gaskets and lume you can read at 200 metres. The professional line, finished like a dress watch.",
    image: photos.sport,
  },
  {
    id: "imperial",
    slug: "imperial",
    name: "Imperial",
    calibre: "H-12",
    referencePrefix: "H.12",
    tagline: "Precious metal",
    description:
      "Yellow gold, rose gold and black DLC. Numbered editions and moonphases for evenings that last longer than the night.",
    image: photos.gold,
  },
  {
    id: "meridian",
    slug: "meridian",
    name: "Meridian",
    calibre: "H-24",
    referencePrefix: "H.24",
    tagline: "The namesake line",
    description:
      "GMT, worldtimer and dual time — watches built around the gold meridian at 12. HORLOGE is named for the clock. This line is named for the line.",
    image: photos.cinematic,
  },
];

export const coreWatches: Product[] = [
  watch({
    slug: "chronograph-one",
    name: "Chronograph One",
    reference: "H.72.40.IV",
    price: 8900,
    novelty: true,
    tagline: "The signature three-register.",
    description:
      "A column-wheel chronograph with an ivory opaline dial, blued hands and a sapphire caseback. The maison’s most requested reference.",
    story:
      "Designed in 2018 as a modern reading of the 1947 timing watches used at Geneva motor clubs. The 40.5 mm case wears closer to 39 on the wrist.",
    diameter: 40.5,
    thickness: 13.2,
    waterResistance: 100,
    movement: "H-72 automatic chronograph",
    movementType: "Chronograph",
    powerReserve: 48,
    material: "Stainless steel",
    crystal: "Double-domed sapphire, AR coated",
    bracelet: "Hand-stitched alligator, steel pin buckle",
    complications: ["Chronograph", "Date", "Small seconds"],
    availability: "Available",
    images: [photos.ivory, photos.movement, photos.wrist, photos.side],
    design: steelChrono,
  }),
  watch({
    slug: "chronograph-dual",
    name: "Chronograph Dual",
    reference: "H.72.41.BK",
    price: 9800,
    tagline: "Black opaline. Two counters.",
    description:
      "The Dual drops the running seconds for a cleaner bi-compax layout. A smoked black dial with silver subdials and a tachymeter rehaut.",
    story:
      "Requested by collectors who found the three-register too busy. The Dual is the atelier’s answer: timing, without the chatter.",
    diameter: 41,
    thickness: 13.4,
    waterResistance: 100,
    movement: "H-72D automatic chronograph",
    movementType: "Chronograph",
    powerReserve: 48,
    material: "Stainless steel",
    crystal: "Sapphire, AR coated",
    bracelet: "Black alligator",
    complications: ["Chronograph", "Tachymeter"],
    availability: "In boutique",
    images: [photos.black, photos.side, photos.movement],
    design: {
      ...steelChrono,
      dial: "#161412",
      dialText: "#f4efe6",
      bezel: "tachymeter",
      strapColor: "#14110f",
    },
  }),
  watch({
    slug: "apex-sport",
    name: "Apex Sport",
    reference: "H.90.41.CER",
    price: 12400,
    badge: "New",
    novelty: true,
    tagline: "Ceramic bezel. 70-hour reserve.",
    description:
      "A 41 mm sport watch with a unidirectional ceramic bezel, high-contrast dial and an integrated steel bracelet.",
    story:
      "Apex was developed with a sailing team in Brittany. The bezel clicks are deliberately loud. The bracelet tapers from 22 to 16 mm.",
    diameter: 41,
    thickness: 12.8,
    waterResistance: 200,
    movement: "H-90 automatic",
    movementType: "Automatic",
    powerReserve: 70,
    material: "Steel, ceramic bezel",
    crystal: "Sapphire, AR coated both sides",
    bracelet: "Integrated steel bracelet, folding clasp",
    complications: ["Date", "Unidirectional bezel"],
    availability: "Available",
    images: [photos.sport, photos.wrist, photos.side],
    design: {
      caseMetal: "steel",
      dial: "#12151c",
      dialText: "#f4efe6",
      markers: "baton",
      hands: "sport",
      bezel: "tachymeter",
      strap: "bracelet",
      strapColor: "#c5c7ca",
      dateWindow: true,
    },
  }),
  watch({
    slug: "diver-300",
    name: "Diver 300",
    reference: "H.90.42.300",
    price: 11200,
    tagline: "The professional diver.",
    description:
      "A 42 mm tool watch rated to 300 metres, with a helium escape valve, snowflake hands and a sandwich dial.",
    story:
      "Issued first to a Mediterranean survey crew. The lume plots are larger than the Heritage line by design — readability over elegance, though it has both.",
    diameter: 42,
    thickness: 14.1,
    waterResistance: 300,
    movement: "H-90D automatic",
    movementType: "Automatic",
    powerReserve: 70,
    material: "Stainless steel",
    crystal: "Sapphire, AR coated",
    bracelet: "Steel bracelet, diving extension",
    complications: ["Date", "Unidirectional bezel", "Helium valve"],
    availability: "Available",
    images: [photos.silver, photos.sport, photos.wrist],
    design: {
      caseMetal: "steel",
      dial: "#0b1c28",
      dialText: "#e8f0ea",
      markers: "dots",
      hands: "sport",
      bezel: "ceramic",
      strap: "bracelet",
      strapColor: "#c5c7ca",
      dateWindow: true,
    },
  }),
  watch({
    slug: "velocity",
    name: "Velocity",
    reference: "H.90T.42.GR",
    price: 13900,
    tagline: "Grade-5 titanium.",
    description:
      "A forest-green sandwich dial in a 42 mm titanium case. Light on the wrist, serious in the water.",
    story:
      "Velocity weighs 68 grams on a textile strap. It was the first HORLOGE case milled from grade-5 rather than grade-2 titanium.",
    diameter: 42,
    thickness: 13.6,
    waterResistance: 200,
    movement: "H-90T automatic",
    movementType: "Automatic",
    powerReserve: 70,
    material: "Grade-5 titanium",
    crystal: "Sapphire, AR coated",
    bracelet: "Woven textile, titanium buckle",
    complications: ["Date", "Ceramic bezel"],
    availability: "Available",
    images: [photos.side, photos.black, photos.wrist],
    design: {
      caseMetal: "black",
      dial: "#1e3a34",
      dialText: "#e8f0ea",
      markers: "dots",
      hands: "sport",
      bezel: "ceramic",
      strap: "nato",
      strapColor: "#1c2430",
      dateWindow: true,
    },
  }),
  watch({
    slug: "apex-gmt",
    name: "Apex GMT",
    reference: "H.90.41.GMT",
    price: 14600,
    badge: "New",
    novelty: true,
    tagline: "Two time zones. One bezel.",
    description:
      "A true GMT with a jumping hour and a 24-hour ceramic bezel. Home time on the 24-hour hand, local time on the hour hand.",
    story:
      "Built for the maison’s boutique directors who live between Geneva, Paris and New York. The bezel is the same ceramic as Apex Sport.",
    diameter: 41,
    thickness: 13.0,
    waterResistance: 150,
    movement: "H-90G automatic GMT",
    movementType: "Automatic",
    powerReserve: 70,
    material: "Stainless steel",
    crystal: "Sapphire, AR coated",
    bracelet: "Steel bracelet",
    complications: ["GMT", "Date", "24-hour bezel"],
    availability: "In boutique",
    images: [photos.black, photos.sport, photos.luxury],
    design: {
      caseMetal: "steel",
      dial: "#10141c",
      dialText: "#f4efe6",
      markers: "baton",
      hands: "sport",
      bezel: "ceramic",
      strap: "bracelet",
      strapColor: "#c5c7ca",
      dateWindow: true,
    },
  }),
  watch({
    slug: "heritage",
    name: "Heritage",
    reference: "H.08.36.EN",
    price: 7400,
    tagline: "Railroad minutes. Modern heart.",
    description:
      "A 36 mm tribute to early maison pocket watches. Enamel-white dial, railroad chapter ring, heat-blued feuille hands.",
    story:
      "The Heritage is the only current reference that a watchmaker still fully assembles by hand, including the enamel firing.",
    diameter: 36,
    thickness: 9.4,
    waterResistance: 30,
    movement: "H-08 manual wind",
    movementType: "Manual",
    powerReserve: 38,
    material: "Stainless steel",
    crystal: "Box sapphire",
    bracelet: "Honey calf, steel buckle",
    complications: ["Small seconds"],
    availability: "Available",
    images: [photos.classic, photos.ivory, photos.wrist],
    design: {
      caseMetal: "steel",
      dial: "#f7f4ee",
      dialText: "#1c1a16",
      markers: "arabic",
      hands: "dauphine",
      bezel: "none",
      strap: "leather",
      strapColor: "#8a5a32",
      dateWindow: false,
    },
  }),
  watch({
    slug: "heritage-date",
    name: "Heritage Date",
    reference: "H.08.36.DT",
    price: 7900,
    tagline: "The same enamel. A window for the day.",
    description:
      "Heritage, with a discreet date at 3 o’clock. For those who want the origin line on a working week.",
    story:
      "The date wheel is the same as Chronograph One, reduced. It is the most common first HORLOGE for new collectors.",
    diameter: 36,
    thickness: 9.8,
    waterResistance: 30,
    movement: "H-08D automatic",
    movementType: "Automatic",
    powerReserve: 42,
    material: "Stainless steel",
    crystal: "Box sapphire",
    bracelet: "Black calf",
    complications: ["Date"],
    availability: "Available",
    images: [photos.ivory, photos.classic, photos.wrist],
    design: {
      caseMetal: "steel",
      dial: "#f3ead8",
      dialText: "#1a1814",
      markers: "arabic",
      hands: "dauphine",
      bezel: "none",
      strap: "leather",
      strapColor: "#2a1f18",
      dateWindow: true,
    },
  }),
  watch({
    slug: "horizon-34",
    name: "Horizon 34",
    reference: "H.12.34.RG",
    price: 9200,
    tagline: "Rose gold. A smaller wrist.",
    description:
      "A 34 mm extra-thin automatic in rose gold with a silver-grained dial. Designed to wear as easily with linen as with evening clothes.",
    story:
      "Horizon was drawn for the maison’s centenary as a unisex extra-thin. It is the thinnest cased watch HORLOGE currently makes.",
    diameter: 34,
    thickness: 7.9,
    waterResistance: 30,
    movement: "H-12 extra-thin automatic",
    movementType: "Automatic",
    powerReserve: 42,
    material: "18k rose gold",
    crystal: "Box sapphire",
    bracelet: "Glazed alligator, rose gold buckle",
    complications: [],
    availability: "In boutique",
    images: [photos.gold, photos.classic, photos.luxury],
    design: {
      caseMetal: "rose",
      dial: "#efe6d6",
      dialText: "#3a2a12",
      markers: "baton",
      hands: "dauphine",
      bezel: "none",
      strap: "leather",
      strapColor: "#5a3024",
      dateWindow: false,
    },
  }),
  watch({
    slug: "imperial-gold",
    name: "Imperial Gold",
    reference: "H.12.38.YG",
    price: 24900,
    tagline: "Warm metal. Quiet authority.",
    description:
      "Eighteen-karat yellow gold, champagne sunray dial, applied Roman numerals. A dress watch meant to be inherited.",
    story:
      "Imperial Gold is finished with a fluted bezel cut in the same workshop as the 1930s pocket watches. Each case is numbered.",
    diameter: 38,
    thickness: 8.6,
    waterResistance: 50,
    movement: "H-12 extra-thin automatic",
    movementType: "Automatic",
    powerReserve: 42,
    material: "18k yellow gold",
    crystal: "Box sapphire",
    bracelet: "Glazed alligator, gold buckle",
    complications: ["Date"],
    availability: "In boutique",
    images: [photos.gold, photos.luxury, photos.wrist],
    design: {
      caseMetal: "gold",
      dial: "#c5a46a",
      dialText: "#3a2a12",
      markers: "roman",
      hands: "dauphine",
      bezel: "fluted",
      strap: "leather",
      strapColor: "#3b2418",
      dateWindow: true,
    },
  }),
  watch({
    slug: "imperial-moon",
    name: "Imperial Moon",
    reference: "H.12.40.MN",
    price: 28600,
    tagline: "A sky, under sapphire.",
    description:
      "A 40 mm moonphase in rose gold. The celestial disc is hand-painted; the stars are gold leaf.",
    story:
      "Moon was a 2024 novelty. Only 88 pieces are made each year. The moonphase is accurate to 122 years.",
    diameter: 40,
    thickness: 11.2,
    waterResistance: 30,
    movement: "H-12M automatic moonphase",
    movementType: "Automatic",
    powerReserve: 42,
    material: "18k rose gold",
    crystal: "Box sapphire",
    bracelet: "Midnight alligator",
    complications: ["Moonphase", "Date"],
    availability: "Waitlist",
    images: [photos.luxury, photos.gold, photos.movement],
    design: {
      caseMetal: "rose",
      dial: "#1a1520",
      dialText: "#e8d5a3",
      markers: "roman",
      hands: "dauphine",
      bezel: "fluted",
      strap: "leather",
      strapColor: "#1a1218",
      dateWindow: true,
    },
  }),
  watch({
    slug: "noir",
    name: "Noir",
    reference: "H.12G.39.AT",
    price: 31900,
    limited: true,
    badge: "192 pcs",
    tagline: "Midnight, in gold.",
    description:
      "Black DLC over steel, a sunray midnight dial and yellow-gold dauphine hands. An atelier edition of 192 numbered pieces.",
    story:
      "When 192 are spoken for, the reference closes forever. The DLC is applied in Geneva; the gold hands are made in-house.",
    diameter: 39,
    thickness: 9.1,
    waterResistance: 50,
    movement: "H-12G automatic",
    movementType: "Automatic",
    powerReserve: 42,
    material: "Steel, black DLC",
    crystal: "Double-domed sapphire",
    bracelet: "Black alligator",
    complications: ["Date"],
    availability: "Waitlist",
    images: [photos.luxury, photos.black, photos.cinematic],
    design: {
      caseMetal: "black",
      dial: "#0e1420",
      dialText: "#e8d5a3",
      markers: "baton",
      hands: "dauphine",
      bezel: "fluted",
      strap: "leather",
      strapColor: "#14110f",
      dateWindow: true,
    },
  }),
];

export type JournalSection = {
  /** Anchor target for the table of contents; stable, never printed. */
  id: string;
  heading: string;
  paragraphs: string[];
};

export type JournalAuthor = {
  name: string;
  role: string;
};

export type JournalPost = {
  slug: string;
  title: string;
  /** ISO date. The Journal always renders newest first, sorted from this field. */
  published: string;
  category: string;
  /** Standfirst: printed under the title and as the feed summary. */
  excerpt: string;
  /** Descriptive alt text for the post image (never a keyword list). */
  imageAlt: string;
  image: string;
  /** Opening paragraph, set larger than the body. */
  intro: string;
  author: JournalAuthor;
  sections: JournalSection[];
  /** Slugs of the watches the piece refers to, shown as "Related watches". */
  relatedWatches: string[];
};

export type JournalEntry = JournalPost & {
  /** Human date, e.g. "4 April 2026". `<time dateTime>` carries the ISO value. */
  date: string;
  publishedDate: Date;
  /** Words at 200 per minute, rounded, never below one. */
  readingMinutes: number;
  /** Long pieces get a table of contents and a wider measure. */
  isLong: boolean;
};

const WORDS_PER_MINUTE = 200;
const LONG_FORM_MINUTES = 3;

const journalPosts: JournalPost[] = [
  {
    slug: "the-meridian",
    title: "Why every dial carries a gold line at 12",
    published: "2026-04-04",
    category: "Identity",
    excerpt:
      "The meridian is not a logo applied to a watch. It is the watch’s thesis: a single, vertical agreement with Geneva.",
    image: photos.journalMeridian,
    imageAlt:
      "Cream grand feu enamel dial in raking light, a single hair-thin gold meridian running from the top edge toward the centre.",
    intro:
      "HORLOGE is an old French word for clock. Our mark is a meridian — the line by which a city agrees what hour it is. We draw it in gold, thinner than a hair, at 12 on every dial that leaves the rue du Rhône.",
    author: { name: "Camille Énaud", role: "Editor, Maison Horloge" },
    relatedWatches: ["horizon-34", "heritage", "diver-300"],
    sections: [
      {
        id: "a-line-not-a-logo",
        heading: "A line, not a logo",
        paragraphs: [
          "Most houses answer the question of identity with a signet: an anchor, a crown, a winged star. A signet is applied after the fact. It can be removed, enlarged, or licensed to a perfume. Ours cannot. The meridian is cut into the dial itself, between 12 and the minute track, and it reads as a mistake in the layout until you understand it.",
          "That is deliberate. A mark that looks like a drafting line does not decorate the dial; it measures it. The line divides the upper hemisphere into two arcs of thirty minutes and quietly insists that the watch is an instrument before it is jewellery.",
        ],
      },
      {
        id: "what-geneva-agrees",
        heading: "What Geneva agrees",
        paragraphs: [
          "A meridian is a claim of consensus. Before the railways, every town kept its own noon; a traveller reset his watch at each stagecoach. Geneva’s observatory, the same institution that later certified our movements, was founded to publish one time for the whole canton — a single vertical line agreed by watchmakers, astronomers and the post.",
          "When we put that line on a dial, we are not claiming to own time. We are claiming to belong to a place that decided, together, what time it was. In a maison that has been in the same street since 1924, this is the least sentimental thing we can say about ourselves.",
        ],
      },
      {
        id: "drawn-by-hand",
        heading: "Drawn by hand, then milled",
        paragraphs: [
          "The line is drawn at five times scale by the dial designer, then reduced photographically — the same method used for the guilloché patterns on the Meridian line. It is 0.06 mm wide, a little under a human hair, and it stops 0.4 mm short of the minute track. That gap took two years to settle. Without it, the meridian collides with the 60-second track at exactly the moment the eye wants a pause.",
          "On lacquer and enamel dials the line is printed before firing, so it sits beneath the glaze. On sunburst dials it is applied after the brushing, because the abrasive pass would blur it into the surface. Two processes, one mark, no exceptions for cost.",
        ],
      },
      {
        id: "on-every-dial",
        heading: "On every dial, without exception",
        paragraphs: [
          "You will find the meridian on a Heritage with a grand feu dial and on a Diver 500 in steel with a 300-metre rating. You will find it on a prototype that never entered production and on the watch the cabinet keeps for loan. If a dial leaves this house without it, it is not ours, whatever the caseback says.",
          "The only dial that carries it turned out of sight is the Imperial Moon: the meridian is engraved on the moon-phase aperture bridge, visible through the caseback. We did not want a gold line on an aventurine dial — the sky is already drawn — but the rule does not bend. It moves.",
        ],
      },
      {
        id: "reading-the-line",
        heading: "Reading the line",
        paragraphs: [
          "Clients often ask, at a boutique table, whether the line does anything. It does nothing. It does not beat, it does not serve the seconds hand, it adds no value to the movement. It is the one part of the watch that exists only to say what the watch believes.",
          "That is what we mean by tempus compositum, time composed. Not a slogan for the website, but a small, vertical agreement printed under the enamel: the hour is shared, the line is ours.",
        ],
      },
    ],
  },
  {
    slug: "column-wheel",
    title: "Why we still insist on a column wheel",
    published: "2026-03-12",
    category: "Calibres",
    excerpt:
      "Cam-actuated chronographs are cheaper. They are also less pleasant to use. A note from the movement atelier.",
    image: photos.journalColumnWheel,
    imageAlt:
      "Polished steel column wheel and chronograph levers on an exposed movement, lit on a dark atelier bench.",
    intro:
      "The H-72 is a column-wheel chronograph because start, stop and reset should feel like three distinct mechanical events — not like pressing a plastic shutter. This is a defence of a component that costs us money on every movement we sell.",
    author: { name: "Théo Vaucher", role: "Movement atelier" },
    relatedWatches: ["chronograph-one", "chronograph-dual", "apex-gmt"],
    sections: [
      {
        id: "three-events",
        heading: "Three events, not one button",
        paragraphs: [
          "Press the pusher on a cam-actuated chronograph and a single lever sweeps across a set of plastic-looking cams, doing everything at once. It works. It is reliable. It also feels like a light switch, because a light switch is what it is.",
          "On a column-wheel movement the pusher advances a steel column one step. Each step releases a different lever: one starts the chronograph wheel, the next stops it, the third lets it fall back to zero. Three events, three positions, and a pusher travel you can feel through a shirt cuff. It is a small, unnecessary luxury of the sort this house has never been able to resist.",
        ],
      },
      {
        id: "why-a-wheel",
        heading: "Why the wheel is round",
        paragraphs: [
          "The column is a cylinder with vertical flutes, machined to a tolerance of two microns and polished by hand on a jasper stone. When the pusher turns it one step, every lever that touches it either rises onto a flute or falls into a groove. There is no spring fighting a cam; the geometry does the work.",
          "That geometry is why a column-wheel chronograph can be serviced in ten years and still return to the same feel. Cams wear where they slide, and a cam that has worn no longer releases cleanly. A column that has worn has simply become a slightly smaller column.",
        ],
      },
      {
        id: "the-h-72-bench",
        heading: "Sixty hours on the bench",
        paragraphs: [
          "The H-72 begins as 214 components; 63 of them are in the chronograph module alone. One watchmaker assembles the entire module, times it on a six-position timing machine, then dismantles the start-stop lever, adjusts it, and reassembles. The lever is adjusted twice before the movement is cased, and once after a fortnight of running.",
          "We publish a 40-hour power reserve for the H-72. On the bench it usually measures between 43 and 46. We print the number the movement guarantees cold, not the number it achieves warm.",
        ],
      },
      {
        id: "what-the-wrist-feels",
        heading: "What the wrist feels",
        paragraphs: [
          "There is a moment clients recognise immediately, even without being told what to look for. You press to start; the seconds hand begins without a stutter. You press to stop; the hand freezes exactly where the lever met the wheel. You press again; it snaps back to twelve with a single clean report, not a rattle.",
          "Collectors feel the difference the first time they time a meeting they did not need to time. That is the whole test. If the watch invites you to press it for no reason, the mechanism has done its job.",
        ],
      },
      {
        id: "the-cost-we-accept",
        heading: "The cost we accept",
        paragraphs: [
          "A cam module can be produced for perhaps a fifth of what our chronograph module costs, and it would pass every accuracy test we run. We keep the wheel because the alternative is a watch that measures intervals while feeling like an appliance.",
          "Every Chronograph One and Chronograph Dual leaves with the same 63-part module, the same twice-adjusted lever and the same hand-polished column. It is the slowest thing we make, and the reason the line exists.",
        ],
      },
    ],
  },
  {
    slug: "enamel-firing",
    title: "Firing the Heritage dial",
    published: "2026-02-02",
    category: "The Atelier",
    excerpt:
      "Grand feu enamel is unforgiving. About four in ten dials crack in the kiln. The rest become Heritage.",
    image: photos.journalEnamel,
    imageAlt:
      "Cream enamel dial resting beside brass firing tongs and a dish of powdered enamel, the kiln glowing behind.",
    intro:
      "Each Heritage dial is fired several times at over 800°C. A draught, a speck of dust, a pour half a gram too thick — any one of them can ruin a day of work. We do not outsource it, and we do not fire it anywhere else.",
    author: { name: "Inès Grandet", role: "Dial workshop" },
    relatedWatches: ["heritage", "heritage-date", "imperial-moon"],
    sections: [
      {
        id: "four-in-ten",
        heading: "Four in ten",
        paragraphs: [
          "The workshop keeps the figure on the wall: roughly 40 per cent of fired dials are rejected. They crack at the centre, cloud at the edge, or take the gold meridian unevenly and have to be stripped and begun again. A dial that has been fired four times and then cracks on the fifth firing has cost a week of one person’s attention.",
          "This is not a boast about difficulty. It is a cost we publish because the alternative — a dial that is 100 per cent reliable because it is not enamel — is available to anyone, and we would rather you knew what you were choosing.",
        ],
      },
      {
        id: "into-the-kiln",
        heading: "Into the kiln",
        paragraphs: [
          "The copper blank is domed, cleaned, and coated with a ground layer of powdered glass suspended in water. The first firing fuses that layer at 820°C. Then comes the colour: three passes for a cream dial, five for the bleu nuit of the Imperial Moon. Each pass is a few seconds in the kiln, and each pass must be perfectly dry before the next, or the trapped moisture lifts the enamel in a blister you will see immediately and forever.",
          "The meridian is applied between the third and fourth firing, in gold powder, so the glaze closes over it. You cannot feel the line with a fingernail. You can only see it catch.",
        ],
      },
      {
        id: "the-eight-metres",
        heading: "The eight metres",
        paragraphs: [
          "The kiln sits eight metres from the casing bench, on purpose. A fired dial is carried, uncovered, across that distance by the person who fired it, and any wrist that has been too quick shows in the finish. Eight metres is the distance at which a walk becomes a decision to walk slowly.",
          "Grand feu enamel is the only part of a Heritage that we cannot schedule. A dial is ready when it survives, not when the order book needs it. Clients are told four to six months; the workshop is told nothing at all.",
        ],
      },
    ],
  },
  {
    slug: "wearing-gold",
    title: "How to wear yellow gold in 2026",
    published: "2026-01-19",
    category: "Style",
    excerpt: "Imperial Gold is not a tuxedo watch. It is a Tuesday watch, if the Tuesday is yours.",
    image: photos.journalGold,
    imageAlt:
      "Yellow-gold watch with a champagne dial worn under the cuff of a navy knitted sweater, seen from the wrist.",
    intro:
      "Gold has spent thirty years being apologised for. We would like to end the apology. The Imperial Gold was drawn to be worn on an ordinary morning, and it is the better for it.",
    author: { name: "Camille Énaud", role: "Editor, Maison Horloge" },
    relatedWatches: ["imperial-gold", "noir", "horizon-34"],
    sections: [
      {
        id: "the-38mm-case",
        heading: "The 38 mm case",
        paragraphs: [
          "The case was drawn at 38 mm to disappear under a shirt cuff and to appear over a knit. Its lugs curve early, so the watch sits on the wrist rather than on top of it, and the gold is brushed on the flanks and polished only on the bezel — which means the first scratch lands where nobody is looking.",
          "Gold reads quieter when the dial is champagne rather than white. White makes yellow gold look borrowed; champagne makes it look chosen. The meridian at 12 does the rest.",
        ],
      },
      {
        id: "tuesday-not-black-tie",
        heading: "Tuesday, not black tie",
        paragraphs: [
          "Wear it with a navy crew neck and denim, with a grey flannel suit, with a linen shirt in August. Do not save it for an invitation. A dress watch that only appears at black tie is a watch that spends its life in a box being safe.",
          "If you are waiting for the right evening to wear gold, you will wait too long. The right evening is a Tuesday, and the dinner is one you booked yourself.",
        ],
      },
    ],
  },
];

const journalDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function readingMinutes(post: JournalPost): number {
  const words = [post.intro, ...post.sections.flatMap((section) => [section.heading, ...section.paragraphs])]
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export const journal: JournalEntry[] = [...journalPosts]
  .sort((a, b) => b.published.localeCompare(a.published))
  .map((post) => {
    const minutes = readingMinutes(post);
    return {
      ...post,
      date: journalDateFormat.format(new Date(`${post.published}T00:00:00Z`)),
      publishedDate: new Date(`${post.published}T00:00:00Z`),
      readingMinutes: minutes,
      isLong: minutes >= LONG_FORM_MINUTES,
    };
  });

/**
 * The essays either side of `slug` in publication order. `previous` is the
 * older piece, `next` the newer one — so "previous" always goes backwards in
 * time, whatever the order on screen.
 */
export function journalNeighbours(slug: string): {
  previous?: JournalEntry;
  next?: JournalEntry;
} {
  const index = journal.findIndex((post) => post.slug === slug);
  if (index === -1) return {};
  return { previous: journal[index + 1], next: journal[index - 1] };
}

/** The table of contents: only long pieces earn one. */
export function journalContents(post: JournalEntry): JournalSection[] {
  return post.isLong ? post.sections : [];
}

export const services = [
  {
    slug: "maintenance",
    title: "Complete service",
    duration: "8–12 weeks",
    body: "Full disassembly, cleaning, oiling, regulation in five positions, and a two-week timing check before the watch leaves Geneva.",
  },
  {
    slug: "polish",
    title: "Case & bracelet refresh",
    duration: "3 weeks",
    body: "Brushed surfaces stay brushed. Polished surfaces stay polished. We never drag a satin finish into a mirror by accident.",
  },
  {
    slug: "warranty",
    title: "International warranty",
    duration: "5 years",
    body: "Every HORLOGE is guaranteed against manufacturing defects for five years. Register your watch to extend courtesy movement care.",
  },
  {
    slug: "register",
    title: "Register your timepiece",
    duration: "Same day",
    body: "Enter your reference and the caseback number. We will attach the watch to your maison record for service and heritage.",
  },
];

export const quiz = [
  {
    key: "occasion",
    question: "How will you wear it most?",
    options: [
      { id: "everyday", label: "Every day", collections: ["Heritage", "Chronograph", "Meridian"] },
      { id: "water", label: "Near water, or in it", collections: ["Diver"] },
      { id: "evening", label: "Evenings and occasions", collections: ["Imperial", "Heritage"] },
      { id: "timing", label: "I like to time things", collections: ["Chronograph"] },
      { id: "travel", label: "I live in more than one city", collections: ["Meridian"] },
    ],
  },
  {
    key: "size",
    question: "What diameter feels right?",
    options: [
      { id: "small", label: "Under 37 mm", max: 37 },
      { id: "mid", label: "38–41 mm", min: 38, max: 41 },
      { id: "large", label: "42 mm and above", min: 42 },
    ],
  },
  {
    key: "metal",
    question: "Which metal are you drawn to?",
    options: [
      { id: "steel", label: "Steel", metals: ["steel"] },
      { id: "gold", label: "Yellow or rose gold", metals: ["gold", "rose"] },
      { id: "dark", label: "Titanium or black DLC", metals: ["black"] },
    ],
  },
];
