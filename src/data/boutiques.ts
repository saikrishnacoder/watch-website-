/**
 * The five houses, in the order they appear everywhere on the site and in the
 * viewing form. `id` is what the form submits; `city` is what visitors read.
 *
 * Each house carries two views of the same facts: the display lines printed on
 * /boutique (`address`, `hours`) and the structured fields that feed its
 * schema.org LocalBusiness entry (`postal`, `openingHours`).
 */
export type SchemaDay =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

export type PostalAddress = {
  street: string;
  locality: string;
  region?: string;
  postalCode: string;
  country: string;
  countryCode: string;
};

export type OpeningHours = {
  /** Days the salon opens, in schema.org day names, week order. */
  days: readonly SchemaDay[];
  /** 24-hour "HH:MM". */
  opens: string;
  closes: string;
};

export type Boutique = {
  id: "geneva" | "paris" | "london" | "new-york" | "tokyo";
  city: string;
  address: string;
  hours: string;
  phone: string;
  postal: PostalAddress;
  openingHours: OpeningHours;
};

export const boutiques: readonly Boutique[] = [
  {
    id: "geneva",
    city: "Geneva",
    address: "12 Rue du Rhône, 1204",
    hours: "Tue–Sat, 10:00–18:30",
    phone: "+41 22 555 1924",
    postal: {
      street: "12 Rue du Rhône",
      locality: "Geneva",
      postalCode: "1204",
      country: "Switzerland",
      countryCode: "CH",
    },
    openingHours: {
      days: ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "10:00",
      closes: "18:30",
    },
  },
  {
    id: "paris",
    city: "Paris",
    address: "18 Place Vendôme, 75001",
    hours: "Mon–Sat, 11:00–19:00",
    phone: "+33 1 55 00 19 24",
    postal: {
      street: "18 Place Vendôme",
      locality: "Paris",
      postalCode: "75001",
      country: "France",
      countryCode: "FR",
    },
    openingHours: {
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "11:00",
      closes: "19:00",
    },
  },
  {
    id: "london",
    city: "London",
    address: "14 Old Bond Street, W1S 4PP",
    hours: "Mon–Sat, 10:00–18:00",
    phone: "+44 20 7946 1924",
    postal: {
      street: "14 Old Bond Street",
      locality: "London",
      postalCode: "W1S 4PP",
      country: "United Kingdom",
      countryCode: "GB",
    },
    openingHours: {
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "10:00",
      closes: "18:00",
    },
  },
  {
    id: "new-york",
    city: "New York",
    address: "727 Fifth Avenue, NY 10022",
    hours: "Mon–Sat, 10:00–18:00",
    phone: "+1 212 555 1924",
    postal: {
      street: "727 Fifth Avenue",
      locality: "New York",
      region: "NY",
      postalCode: "10022",
      country: "United States",
      countryCode: "US",
    },
    openingHours: {
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "10:00",
      closes: "18:00",
    },
  },
  {
    id: "tokyo",
    city: "Tokyo",
    address: "6-8-3 Ginza, Chuo-ku",
    hours: "Wed–Mon, 11:00–19:00",
    phone: "+81 3 5551 1924",
    postal: {
      street: "6-8-3 Ginza, Chuo-ku",
      locality: "Tokyo",
      postalCode: "104-0061",
      country: "Japan",
      countryCode: "JP",
    },
    openingHours: {
      days: ["Monday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: "11:00",
      closes: "19:00",
    },
  },
];

export const boutiqueIds = boutiques.map((house) => house.id);

export function boutiqueById(id: string): Boutique | undefined {
  return boutiques.find((house) => house.id === id);
}
