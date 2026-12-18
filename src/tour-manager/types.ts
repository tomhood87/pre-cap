// The Tour Manager holiday shape the adapter reads: the fields returned by the
// GraphQL `holiday` query, with extra prices attached over REST. Copied from
// the Llama site's `types/holiday.ts`; every field is optional, so a site's
// own holiday type passes as long as it has the same shape.

export type HolidaySeo = {
  meta_title?: string | null;
  meta_description?: string | null;
};

export type HolidayCategory = {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  description?: string | null;
  parent?: {
    id?: string | null;
    name?: string | null;
  } | null;
};

export type HolidayLocation = {
  name?: string | null;
  slug?: string | null;
  ancestors?: Array<{
    name?: string | null;
    category?: {
      name?: string | null;
    } | null;
  }> | null;
  parent?: {
    name?: string | null;
    category?: {
      name?: string | null;
    } | null;
  } | null;
  category?: {
    name?: string | null;
    parent?: {
      name?: string | null;
    } | null;
  } | null;
  children?: Array<{
    name?: string | null;
    parent?: {
      name?: string | null;
      category?: {
        name?: string | null;
      } | null;
    } | null;
  }> | null;
  images?: HolidayImage[] | null;
};

export type HolidayContentItem = {
  id?: string | null;
  title?: string | null;
  content?: string | null;
  category?: HolidayCategory | null;
  images?: HolidayImage[] | null;
};

export type HolidayFieldString = {
  __typename?: "StringFieldData" | null;
  name?: string | null;
  string?: string | null;
};

export type HolidayFieldNumber = {
  __typename?: "NumberFieldData" | null;
  name?: string | null;
  number?: number | null;
};

export type HolidayFieldBool = {
  __typename?: "BoolFieldData" | null;
  name?: string | null;
  bool?: boolean | null;
};

export type HolidayFieldStringList = {
  __typename?: "StringListFieldData" | null;
  name?: string | null;
  values?: Array<string | null> | null;
};

export type HolidayFieldData =
  | HolidayFieldString
  | HolidayFieldNumber
  | HolidayFieldBool
  | HolidayFieldStringList
  | ({
      __typename?: string | null;
      name?: string | null;
    } & Record<string, unknown>);

export type HolidayImage = {
  id?: string | null;
  title?: string | null;
  description?: string | null;
  tags?: Array<string | null> | null;
  category?: {
    name?: string | null;
  } | null;
  height?: number | null;
  width?: number | null;
  published?: boolean | null;
  hero?: string | null;
  ext_card?: string | null;
  card?: string | null;
  gallery?: string | null;
  gallery_thumb?: string | null;
  cta?: string | null;
};

export type HolidayMap = {
  id?: string | null;
  title?: string | null;
  data?: string | null;
};

export type HolidayPrice = {
  id?: string | null;
  currency?: string | null;
  value?: number | null;
  on_sale?: boolean | null;
  previous_value?: number | null;
  deposit?: number | null;
  option?: {
    id?: string | null;
    name?: string | null;
    category?: {
      name?: string | null;
    } | null;
    constraints?: {
      min_age?: number | null;
      max_age?: number | null;
      passenger_sex?: Array<string | null> | null;
    } | null;
    web_bookable?: boolean | null;
    published?: boolean | null;
  } | null;
};

export type HolidayDepartureElement = {
  id?: string | null;
  element?: {
    id?: string | null;
    category?: {
      name?: string | null;
    } | null;
    name?: string | null;
    published?: boolean | null;
    is_package?: boolean | null;
  } | null;
  inventory?: {
    capacity?: number | null;
    available?: number | null;
  } | null;
  prices?: HolidayPrice[] | null;
};

export type HolidayDeparture = {
  id?: string | null;
  published?: boolean | null;
  start?: string | null;
  end?: string | null;
  range_type?: string | null;
  version?: {
    id?: string | null;
    name?: string | null;
    code?: string | null;
  } | null;
  inventory?: {
    type?: string | null;
    capacity?: number | null;
    errata?: string | null;
  } | null;
  categories?: {
    name?: string | null;
    description?: string | null;
    parent?: {
      name?: string | null;
    } | null;
  }[] | null;
  fields?: HolidayFieldData[] | null;
  elements?: HolidayDepartureElement[] | null;
};

export type HolidayItineraryItem = {
  id?: string | null;
  title?: string | null;
  introduction?: string | null;
  description?: string | null;
  S?: number | null;
  E?: number | null;
  B?: boolean | null;
  L?: boolean | null;
  D?: boolean | null;
  content?: {
    title?: string | null;
    content?: string | null;
    images?: HolidayImage[] | null;
  }[] | null;
};

export type HolidayElementOption = {
  id?: string | null;
  name?: string | null;
  leadPrice?: HolidayLeadPrice;
};

export type HolidayLeadPrice = {
  value?: number | null;
  previous_value?: number | null;
  currency?: string | null;
} | null;

export type HolidayElement = {
  id?: string | null;
  name?: string | null;
  is_package?: boolean | null;
  options?: HolidayElementOption[] | null;
};

export type RoomTypePrice = {
  start?: string | null;
  end?: string | null;
  value?: number | null;
  currency?: string | null;
};

export type RoomType = {
  name?: string | null;
  prices?: RoomTypePrice[] | null;
};

export type HolidayAccommodation = {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  description?: string | null;
  introduction?: string | null;
  images?: HolidayImage[] | null;
  categories?: {
    name?: string | null;
    slug?: string | null;
  }[] | null;
  accommodation_content?: HolidayContentItem[] | null;
  roomTypes?: RoomType[] | null;
  fields?: HolidayFieldData[] | null;
};

export type HolidayExtraPrice = {
  start?: string | null;
  end?: string | null;
  value?: number | null;
  currency?: string | null;
  occupancy?: { from?: number | null; to?: number | null } | null;
};

export type HolidayExtra = {
  id?: string | null;
  name?: string | null;
  code?: string | null;
  location?: string | null;
  introduction?: string | null;
  description?: string | null;
  images?: HolidayImage[] | null;
  fields?: HolidayFieldData[] | null;
  /** One row per date range (mirrors Llama's excursion price ranges). */
  extraPrices?: HolidayExtraPrice[] | null;
  categories?: {
    name?: string | null;
    slug?: string | null;
  }[] | null;
  extra_content?: HolidayContentItem[] | null;
};

export type HolidayVersion = {
  id?: string | null;
  name?: string | null;
  code?: string | null;
  ordering?: number | null;
  introduction?: string | null;
  description?: string | null;
  accommodations?: HolidayAccommodation[] | null;
  extras?: HolidayExtra[] | null;
  map?: HolidayMap | null;
  fields?: HolidayFieldData[] | null;
  locations?: HolidayLocation[] | null;
  elements?: HolidayElement[] | null;
  itinerary?: HolidayItineraryItem[] | null;
  departures?: HolidayDeparture[] | null;
};

export type HolidayRelatedItem = {
  id?: string | null;
  name?: string | null;
  code?: string | null;
  slug?: string | null;
};

export type HolidayEdge = {
  id?: string | null;
  destination?: HolidayRelatedItem | null;
};

export type HolidayData = {
  id: string;
  slug?: string | null;
  name?: string | null;
  published?: boolean | null;
  code?: string | null;
  leadPrice?: HolidayLeadPrice;
  seo?: HolidaySeo | null;
  introduction?: string | null;
  description?: string | null;
  locations?: HolidayLocation[] | null;
  categories?: HolidayCategory[] | null;
  fields?: HolidayFieldData[] | null;
  holiday_content?: HolidayContentItem[] | null;
  images?: HolidayImage[] | null;
  versions?: HolidayVersion[] | null;
  edges?: HolidayEdge[] | null;
};
