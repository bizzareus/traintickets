export type Station = {
  code: string;
  name: string;
  slug: string;
};

export type RouteData = {
  origin: Station;
  destination: Station;
  originCity: string;
  destinationCity: string;
  trainNumbers: string[];
};

export const STATIONS: Station[] = [
  { code: "NDLS", name: "New Delhi", slug: "delhi" },
  { code: "MMCT", name: "Mumbai Central", slug: "mumbai" },
  { code: "HWH", name: "Howrah", slug: "kolkata" },
  { code: "MAS", name: "Chennai Central", slug: "chennai" },
  { code: "SBC", name: "KSR Bengaluru", slug: "bengaluru" },
  { code: "PNBE", name: "Patna Jn", slug: "patna" },
  { code: "DNR", name: "Danapur", slug: "danapur" },
  { code: "PUNE", name: "Pune Jn", slug: "pune" },
  { code: "BSB", name: "Varanasi Jn", slug: "varanasi" },
  { code: "LKO", name: "Lucknow Charbagh", slug: "lucknow" },
  { code: "SC", name: "Secunderabad", slug: "hyderabad" },
  { code: "ADI", name: "Ahmedabad", slug: "ahmedabad" },
  { code: "JAT", name: "Jammu Tawi", slug: "jammu" },
  { code: "MAO", name: "Madgaon Goa", slug: "goa" },
  { code: "PURI", name: "Puri", slug: "puri" },
  { code: "ST", name: "Surat", slug: "surat" },
  { code: "DBG", name: "Darbhanga", slug: "darbhanga" },
  { code: "CDG", name: "Chandigarh", slug: "chandigarh" },
  { code: "ASR", name: "Amritsar", slug: "amritsar" },
  { code: "CNB", name: "Kanpur Central", slug: "kanpur" },
  { code: "JP", name: "Jaipur", slug: "jaipur" },
  { code: "AGC", name: "Agra Cantt", slug: "agra" },
  { code: "GWL", name: "Gwalior Jn", slug: "gwalior" },
  { code: "BPL", name: "Bhopal Jn", slug: "bhopal" },
  { code: "PRYJ", name: "Prayagraj Jn", slug: "prayagraj" },
  { code: "KOTA", name: "Kota Jn", slug: "kota" },
  { code: "AII", name: "Ajmer Jn", slug: "ajmer" },
  { code: "BRC", name: "Vadodara Jn", slug: "vadodara" },
  { code: "NK", name: "Nashik Road", slug: "nashik" },
  { code: "MYS", name: "Mysuru Jn", slug: "mysuru" },
  { code: "ERS", name: "Ernakulam Jn", slug: "ernakulam" },
  { code: "BZA", name: "Vijayawada Jn", slug: "vijayawada" },
  { code: "VSKP", name: "Visakhapatnam", slug: "visakhapatnam" },
  { code: "BBS", name: "Bhubaneswar", slug: "bhubaneswar" },
  { code: "CBE", name: "Coimbatore Jn", slug: "coimbatore" },
  { code: "MDU", name: "Madurai Jn", slug: "madurai" },
  { code: "DDN", name: "Dehradun", slug: "dehradun" },
  { code: "HW", name: "Haridwar Jn", slug: "haridwar" },
  { code: "JU", name: "Jodhpur Jn", slug: "jodhpur" },
  { code: "NGP", name: "Nagpur", slug: "nagpur" },
  { code: "JBP", name: "Jabalpur", slug: "jabalpur" },
  { code: "MAQ", name: "Mangaluru Central", slug: "mangaluru" },
  { code: "NJP", name: "New Jalpaiguri", slug: "siliguri" },
  { code: "RNC", name: "Ranchi", slug: "ranchi" },
  { code: "INDB", name: "Indore Jn", slug: "indore" },
  { code: "TVC", name: "Trivandrum Central", slug: "trivandrum" },
  { code: "GHY", name: "Guwahati", slug: "guwahati" },
  { code: "UDZ", name: "Udaipur City", slug: "udaipur" },
];

const ROUTE_TRAINS: Record<string, string[]> = {
  "delhi-to-mumbai": ["12952", "12954"],
  "delhi-to-patna": ["12310", "12394"],
  "mumbai-to-danapur": ["12141", "12336"],
  "pune-to-danapur": ["12149"],
  "delhi-to-varanasi": ["22436", "12560"],
  "mumbai-to-bengaluru": ["11301", "11013"],
  "chennai-to-bengaluru": ["12007", "12027", "12607"],
  "kolkata-to-delhi": ["12301", "12381"],
  "delhi-to-kolkata": ["12302", "12314"],
  "bengaluru-to-chennai": ["12008", "12028", "12608"],
  "delhi-to-jammu": ["12425", "12445"],
  "mumbai-to-ahmedabad": ["12009", "12931"],
  "delhi-to-lucknow": ["12004", "12230"],
  "mumbai-to-goa": ["22229", "10103"],
  "kolkata-to-puri": ["22895", "12837"],
  "mumbai-to-delhi": ["12951", "12953"],
  "patna-to-delhi": ["12309", "12393"],
  "mumbai-to-pune": ["12127", "22105"],
  "pune-to-mumbai": ["12128", "22106"],
  "ahmedabad-to-mumbai": ["12010", "12932"],
  "mumbai-to-surat": ["12951", "12953"],
  "surat-to-mumbai": ["12952", "12954"],
  "delhi-to-chandigarh": ["12011", "12045"],
  "chandigarh-to-delhi": ["12012", "12046"],
  "delhi-to-amritsar": ["12013", "12459"],
  "amritsar-to-delhi": ["12014", "12460"],
  "delhi-to-kanpur": ["12034", "12452"],
  "kanpur-to-delhi": ["12033", "12451"],
  "varanasi-to-delhi": ["22435", "12559"],
  "lucknow-to-delhi": ["12003", "12429"],
  "bengaluru-to-hyderabad": ["12786"],
  "hyderabad-to-bengaluru": ["12785"],
  "delhi-to-jaipur": ["12015"],
  "jaipur-to-delhi": ["12016"],
  "kolkata-to-patna": ["12023"],
  "patna-to-kolkata": ["12024"],
  "delhi-to-agra": ["12002", "12050", "12138"],
  "agra-to-delhi": ["12001", "12049", "12137"],
  "delhi-to-gwalior": ["12002", "12050", "12122"],
  "gwalior-to-delhi": ["12001", "12049", "12121"],
  "delhi-to-bhopal": ["12002", "12138", "12148"],
  "bhopal-to-delhi": ["12001", "12137", "12147"],
  "delhi-to-prayagraj": ["12236", "12276", "12302"],
  "prayagraj-to-delhi": ["12235", "12275", "12301"],
  "delhi-to-kota": ["12060", "12218", "12248"],
  "kota-to-delhi": ["12059", "12217", "12247"],
  "jaipur-to-ajmer": ["12015", "12181", "12195"],
  "ajmer-to-jaipur": ["12016", "12182", "12196"],
  "mumbai-to-vadodara": ["12009", "12216", "12227"],
  "vadodara-to-mumbai": ["12010", "12215", "12228"],
  "mumbai-to-nashik": ["12071", "12105", "12107"],
  "nashik-to-mumbai": ["12072", "12106", "12108"],
  "ahmedabad-to-delhi": ["12216", "12473", "12475"],
  "delhi-to-ahmedabad": ["12215", "12474", "12476"],
  "vijayawada-to-visakhapatnam": ["12253", "12375", "12503"],
  "visakhapatnam-to-vijayawada": ["12254", "12376", "12504"],
  "bhubaneswar-to-visakhapatnam": ["12254", "12504", "12508"],
  "visakhapatnam-to-bhubaneswar": ["12253", "12503", "12507"],
  "kolkata-to-bhubaneswar": ["12073", "12245", "12277"],
  "bhubaneswar-to-kolkata": ["12074", "12246", "12278"],
  "chennai-to-coimbatore": ["12243", "12511", "12521"],
  "coimbatore-to-chennai": ["12244", "12512", "12522"],
  "bengaluru-to-mysuru": ["12007", "12577", "12614"],
  "mysuru-to-bengaluru": ["12008", "12578", "12613"],
  "bengaluru-to-ernakulam": ["12677", "12684", "16315"],
  "ernakulam-to-bengaluru": ["12678", "12683", "16316"],
  "hyderabad-to-vijayawada": ["12704", "12706", "12710"],
  "vijayawada-to-hyderabad": ["12703", "12705", "12709"],
  "chennai-to-hyderabad": ["16003"],
  "hyderabad-to-chennai": ["16004"],
  "delhi-to-dehradun": ["12017", "12055", "12401"],
  "dehradun-to-delhi": ["12018", "12056", "12402"],
  "delhi-to-haridwar": ["12017", "12055", "12171"],
  "haridwar-to-delhi": ["12018", "12056", "12172"],
  "delhi-to-jodhpur": ["12323", "12463", "20488"],
  "jodhpur-to-delhi": ["12324", "12464", "20487"],
  "mumbai-to-nagpur": ["12101", "12105", "12139"],
  "nagpur-to-mumbai": ["12102", "12106", "12140"],
  "nagpur-to-bhopal": ["12405", "12409", "12433"],
  "bhopal-to-nagpur": ["12406", "12410", "12434"],
  "kanpur-to-lucknow": ["12004", "12103", "12143"],
  "lucknow-to-kanpur": ["12003", "12104", "12144"],
  "varanasi-to-prayagraj": ["12166", "12381", "12537"],
  "prayagraj-to-varanasi": ["12165", "12382", "12538"],
  "puri-to-bhubaneswar": ["12278", "12801", "12815"],
  "bhubaneswar-to-puri": ["12145", "12277", "12802"],
  "mumbai-to-jabalpur": ["12141", "12165", "12167"],
  "jabalpur-to-mumbai": ["12142", "12166", "12168"],
  "chennai-to-madurai": ["12689", "20601"],
  "madurai-to-chennai": ["12690", "20602"],
  "goa-to-mangaluru": ["12133", "12201", "12218"],
  "mangaluru-to-goa": ["12134", "12202", "12217"],
  "kolkata-to-siliguri": ["12041", "12343", "12345"],
  "siliguri-to-kolkata": ["12042", "12344", "12346"],
  "delhi-to-ranchi": ["12454", "12818", "12826"],
  "ranchi-to-delhi": ["12453", "12817", "12825"],
  "patna-to-varanasi": ["12317", "12325", "12327"],
  "varanasi-to-patna": ["12318", "12326", "12328"],
  "mumbai-to-indore": ["12227", "12961"],
  "indore-to-mumbai": ["12228", "12962"],
  "ernakulam-to-trivandrum": ["12075", "12432", "12644"],
  "trivandrum-to-ernakulam": ["12076", "12431", "12643"],
  "coimbatore-to-ernakulam": ["12511", "12521", "12644"],
  "ernakulam-to-coimbatore": ["12512", "12522", "12643"],
  "delhi-to-guwahati": ["12424", "15910", "20502"],
  "guwahati-to-delhi": ["12423", "20501", "20503"],
  "hyderabad-to-visakhapatnam": ["12704", "12728", "12740"],
  "visakhapatnam-to-hyderabad": ["12703", "12727", "12739"],
  "jaipur-to-jodhpur": ["12249", "12307", "12463"],
  "jodhpur-to-jaipur": ["12250", "12308", "12464"],
  "delhi-to-udaipur": ["12963", "19602", "19610"],
  "udaipur-to-delhi": ["12964", "19601", "19609"],
  "patna-to-darbhanga": ["12436", "12546", "12578"],
  "darbhanga-to-patna": ["12435", "12577"],
  "lucknow-to-varanasi": ["12238", "12318", "12326"],
  "varanasi-to-lucknow": ["12237", "12317", "12325"],
  "chennai-to-vijayawada": ["12077", "12269", "12390"],
  "vijayawada-to-chennai": ["12078", "12270", "12389"],
  "bengaluru-to-coimbatore": ["12257", "12677", "16315"],
  "coimbatore-to-bengaluru": ["12258", "12678", "16316"],
  "ahmedabad-to-jaipur": ["12216", "19263", "19707"],
  "jaipur-to-ahmedabad": ["12215", "19708"],
};

export function isPublishedRoute(slug: string): boolean {
  return Object.hasOwn(ROUTE_TRAINS, slug);
}

export function listCuratedRouteSlugs(): string[] {
  return Object.keys(ROUTE_TRAINS);
}

// Performance Optimization: Map lookup is O(1) compared to STATIONS.find which is O(N) per station scan.
const STATION_BY_SLUG = new Map<string, Station>(
  STATIONS.map((s) => [s.slug, s]),
);

const STATION_BY_CODE = new Map<string, Station>(
  STATIONS.map((s) => [s.code.toUpperCase(), s]),
);

// Performance Optimization: Pre-compute lowercased station names once at module initialization
// to eliminate repeated s.name.toLowerCase() allocations during linear station scans.
const STATIONS_WITH_LOWER_NAME = STATIONS.map((s) => ({
  station: s,
  lowerName: s.name.toLowerCase(),
}));

/**
 * Performance Optimization: Finds a station by exact code match in O(1) time first,
 * falling back to case-insensitive name inclusion match if code is not found.
 */
export function getStationByCodeOrName(
  stationCodeOrName: string,
): Station | undefined {
  if (!stationCodeOrName) return undefined;
  const upper = stationCodeOrName.trim().toUpperCase();
  const byCode = STATION_BY_CODE.get(upper);
  if (byCode) return byCode;

  const lower = stationCodeOrName.trim().toLowerCase();
  return STATIONS_WITH_LOWER_NAME.find((item) => item.lowerName.includes(lower))
    ?.station;
}

export async function getRouteData(
  originSlug: string,
  destSlug: string,
): Promise<RouteData | null> {
  const origin = STATION_BY_SLUG.get(originSlug);
  const dest = STATION_BY_SLUG.get(destSlug);
  const trainNumbers = ROUTE_TRAINS[`${originSlug}-to-${destSlug}`];
  if (!origin || !dest || !trainNumbers) return null;

  return {
    origin,
    destination: dest,
    originCity: originSlug[0].toUpperCase() + originSlug.slice(1),
    destinationCity: destSlug[0].toUpperCase() + destSlug.slice(1),
    trainNumbers,
  };
}

export async function getTopRoutes(): Promise<
  { origin: string; dest: string }[]
> {
  return Object.keys(ROUTE_TRAINS).map((slug) => {
    const [origin, dest] = slug.split("-to-");
    return { origin, dest };
  });
}
