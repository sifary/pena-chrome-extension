/**
 * Curated global city & IANA timezone directory (zero-CDN, local MV3-safe).
 */
export const CURATED_CITIES = [
  // Southeast & East Asia
  { city: 'Kuala Lumpur', country: 'Malaysia', timezone: 'Asia/Kuala_Lumpur', lat: 3.1390, lng: 101.6869, aliases: 'KL MYT Penang Johor' },
  { city: 'Singapore', country: 'Singapore', timezone: 'Asia/Singapore', lat: 1.3521, lng: 103.8198, aliases: 'SG SGT' },
  { city: 'Tokyo', country: 'Japan', timezone: 'Asia/Tokyo', lat: 35.6762, lng: 139.6503, aliases: 'JST Osaka Kyoto' },
  { city: 'Seoul', country: 'South Korea', timezone: 'Asia/Seoul', lat: 37.5665, lng: 126.9780, aliases: 'KST Busan' },
  { city: 'Hong Kong', country: 'China', timezone: 'Asia/Hong_Kong', lat: 22.3193, lng: 114.1694, aliases: 'HK HKT' },
  { city: 'Shanghai', country: 'China', timezone: 'Asia/Shanghai', lat: 31.2304, lng: 121.4737, aliases: 'Beijing Shenzhen CST' },
  { city: 'Taipei', country: 'Taiwan', timezone: 'Asia/Taipei', lat: 25.0330, lng: 121.5654, aliases: 'TW' },
  { city: 'Bangkok', country: 'Thailand', timezone: 'Asia/Bangkok', lat: 13.7563, lng: 100.5018, aliases: 'ICT TH' },
  { city: 'Jakarta', country: 'Indonesia', timezone: 'Asia/Jakarta', lat: -6.2088, lng: 106.8456, aliases: 'WIB ID' },
  { city: 'Manila', country: 'Philippines', timezone: 'Asia/Manila', lat: 14.5995, lng: 120.9842, aliases: 'PHT PH' },
  { city: 'Ho Chi Minh City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh', lat: 10.8231, lng: 106.6297, aliases: 'Saigon Hanoi VN' },
  { city: 'Brunei', country: 'Brunei', timezone: 'Asia/Brunei', lat: 4.9031, lng: 114.9398, aliases: 'Bandar Seri Begawan' },
  { city: 'Phnom Penh', country: 'Cambodia', timezone: 'Asia/Phnom_Penh', lat: 11.5564, lng: 104.9282, aliases: 'KH' },
  { city: 'Yangon', country: 'Myanmar', timezone: 'Asia/Yangon', lat: 16.8661, lng: 96.1951, aliases: 'Rangoon MM' },

  // South & Central Asia
  { city: 'Mumbai', country: 'India', timezone: 'Asia/Kolkata', lat: 19.0760, lng: 72.8777, aliases: 'Delhi Bengaluru Bangalore Chennai IST IN' },
  { city: 'Bengaluru', country: 'India', timezone: 'Asia/Kolkata', lat: 12.9716, lng: 77.5946, aliases: 'Bangalore IST IN' },
  { city: 'Karachi', country: 'Pakistan', timezone: 'Asia/Karachi', lat: 24.8607, lng: 67.0011, aliases: 'Lahore Islamabad PKT PK' },
  { city: 'Dhaka', country: 'Bangladesh', timezone: 'Asia/Dhaka', lat: 23.8103, lng: 90.4125, aliases: 'BD' },
  { city: 'Colombo', country: 'Sri Lanka', timezone: 'Asia/Colombo', lat: 6.9271, lng: 79.8612, aliases: 'LK' },
  { city: 'Kathmandu', country: 'Nepal', timezone: 'Asia/Kathmandu', lat: 27.7172, lng: 85.3240, aliases: 'NP' },
  { city: 'Almaty', country: 'Kazakhstan', timezone: 'Asia/Almaty', lat: 43.2220, lng: 76.8512, aliases: 'KZ' },
  { city: 'Tashkent', country: 'Uzbekistan', timezone: 'Asia/Tashkent', lat: 41.2995, lng: 69.2401, aliases: 'UZ' },

  // Middle East
  { city: 'Dubai', country: 'UAE', timezone: 'Asia/Dubai', lat: 25.2048, lng: 55.2708, aliases: 'Abu Dhabi GST UAE' },
  { city: 'Riyadh', country: 'Saudi Arabia', timezone: 'Asia/Riyadh', lat: 24.7136, lng: 46.6753, aliases: 'Jeddah KSA' },
  { city: 'Doha', country: 'Qatar', timezone: 'Asia/Qatar', lat: 25.2854, lng: 51.5310, aliases: 'QA' },
  { city: 'Kuwait City', country: 'Kuwait', timezone: 'Asia/Kuwait', lat: 29.3759, lng: 47.9774, aliases: 'KW' },
  { city: 'Jerusalem', country: 'Israel', timezone: 'Asia/Jerusalem', lat: 31.7683, lng: 35.2137, aliases: 'Tel Aviv' },
  { city: 'Beirut', country: 'Lebanon', timezone: 'Asia/Beirut', lat: 33.8938, lng: 35.5018, aliases: 'LB' },
  { city: 'Amman', country: 'Jordan', timezone: 'Asia/Amman', lat: 31.9454, lng: 35.9284, aliases: 'JO' },
  { city: 'Tehran', country: 'Iran', timezone: 'Asia/Tehran', lat: 35.6892, lng: 51.3890, aliases: 'IR' },
  { city: 'Baghdad', country: 'Iraq', timezone: 'Asia/Baghdad', lat: 33.3152, lng: 44.3661, aliases: 'IQ' },
  { city: 'Baku', country: 'Azerbaijan', timezone: 'Asia/Baku', lat: 40.4093, lng: 49.8671, aliases: 'AZ' },

  // Europe
  { city: 'London', country: 'UK', timezone: 'Europe/London', lat: 51.5074, lng: -0.1278, aliases: 'GMT BST England Britain Manchester' },
  { city: 'Dublin', country: 'Ireland', timezone: 'Europe/Dublin', lat: 53.3498, lng: -6.2603, aliases: 'IE' },
  { city: 'Lisbon', country: 'Portugal', timezone: 'Europe/Lisbon', lat: 38.7223, lng: -9.1393, aliases: 'PT WET' },
  { city: 'Paris', country: 'France', timezone: 'Europe/Paris', lat: 48.8566, lng: 2.3522, aliases: 'CET CEST FR' },
  { city: 'Berlin', country: 'Germany', timezone: 'Europe/Berlin', lat: 52.5200, lng: 13.4050, aliases: 'Munich Frankfurt CET DE' },
  { city: 'Amsterdam', country: 'Netherlands', timezone: 'Europe/Amsterdam', lat: 52.3676, lng: 4.9041, aliases: 'NL Holland' },
  { city: 'Brussels', country: 'Belgium', timezone: 'Europe/Brussels', lat: 50.8503, lng: 4.3517, aliases: 'BE' },
  { city: 'Zurich', country: 'Switzerland', timezone: 'Europe/Zurich', lat: 47.3769, lng: 8.5417, aliases: 'Geneva CH' },
  { city: 'Madrid', country: 'Spain', timezone: 'Europe/Madrid', lat: 40.4168, lng: -3.7038, aliases: 'Barcelona ES' },
  { city: 'Rome', country: 'Italy', timezone: 'Europe/Rome', lat: 41.9028, lng: 12.4964, aliases: 'Milan IT' },
  { city: 'Vienna', country: 'Austria', timezone: 'Europe/Vienna', lat: 48.2082, lng: 16.3738, aliases: 'AT' },
  { city: 'Prague', country: 'Czechia', timezone: 'Europe/Prague', lat: 50.0755, lng: 14.4378, aliases: 'CZ' },
  { city: 'Warsaw', country: 'Poland', timezone: 'Europe/Warsaw', lat: 52.2297, lng: 21.0122, aliases: 'PL' },
  { city: 'Stockholm', country: 'Sweden', timezone: 'Europe/Stockholm', lat: 59.3293, lng: 18.0686, aliases: 'SE' },
  { city: 'Oslo', country: 'Norway', timezone: 'Europe/Oslo', lat: 59.9139, lng: 10.7522, aliases: 'NO' },
  { city: 'Copenhagen', country: 'Denmark', timezone: 'Europe/Copenhagen', lat: 55.6761, lng: 12.5683, aliases: 'DK' },
  { city: 'Helsinki', country: 'Finland', timezone: 'Europe/Helsinki', lat: 60.1699, lng: 24.9384, aliases: 'FI EET' },
  { city: 'Athens', country: 'Greece', timezone: 'Europe/Athens', lat: 37.9838, lng: 23.7275, aliases: 'GR EET' },
  { city: 'Bucharest', country: 'Romania', timezone: 'Europe/Bucharest', lat: 44.4268, lng: 26.1025, aliases: 'RO' },
  { city: 'Budapest', country: 'Hungary', timezone: 'Europe/Budapest', lat: 47.4979, lng: 19.0402, aliases: 'HU' },
  { city: 'Istanbul', country: 'Turkey', timezone: 'Europe/Istanbul', lat: 41.0082, lng: 28.9784, aliases: 'Ankara TRT TR' },
  { city: 'Kyiv', country: 'Ukraine', timezone: 'Europe/Kyiv', lat: 50.4501, lng: 30.5234, aliases: 'Kiev UA' },
  { city: 'Moscow', country: 'Russia', timezone: 'Europe/Moscow', lat: 55.7558, lng: 37.6173, aliases: 'MSK RU' },
  { city: 'Reykjavik', country: 'Iceland', timezone: 'Atlantic/Reykjavik', lat: 64.1466, lng: -21.9426, aliases: 'IS' },

  // North America
  { city: 'New York', country: 'USA', timezone: 'America/New_York', lat: 40.7128, lng: -74.0060, aliases: 'NYC EST EDT Boston Miami Washington DC' },
  { city: 'Toronto', country: 'Canada', timezone: 'America/Toronto', lat: 43.6532, lng: -79.3832, aliases: 'Montreal Ottawa EST EDT CA' },
  { city: 'Chicago', country: 'USA', timezone: 'America/Chicago', lat: 41.8781, lng: -87.6298, aliases: 'CST CDT Austin Dallas Houston' },
  { city: 'Denver', country: 'USA', timezone: 'America/Denver', lat: 39.7392, lng: -104.9903, aliases: 'MST MDT Salt Lake City' },
  { city: 'Phoenix', country: 'USA', timezone: 'America/Phoenix', lat: 33.4484, lng: -112.0740, aliases: 'Arizona MST' },
  { city: 'Los Angeles', country: 'USA', timezone: 'America/Los_Angeles', lat: 34.0522, lng: -118.2437, aliases: 'LA SF San Francisco Seattle Silicon Valley PST PDT' },
  { city: 'San Francisco', country: 'USA', timezone: 'America/Los_Angeles', lat: 37.7749, lng: -122.4194, aliases: 'SF Bay Area PST PDT' },
  { city: 'Vancouver', country: 'Canada', timezone: 'America/Vancouver', lat: 49.2827, lng: -123.1207, aliases: 'PST PDT CA' },
  { city: 'Anchorage', country: 'USA', timezone: 'America/Anchorage', lat: 61.2181, lng: -149.9003, aliases: 'Alaska AKST' },
  { city: 'Honolulu', country: 'USA', timezone: 'Pacific/Honolulu', lat: 21.3069, lng: -157.8583, aliases: 'Hawaii HST' },
  { city: 'Halifax', country: 'Canada', timezone: 'America/Halifax', lat: 44.6488, lng: -63.5752, aliases: 'AST' },
  { city: 'Mexico City', country: 'Mexico', timezone: 'America/Mexico_City', lat: 19.4326, lng: -99.1332, aliases: 'CDMX MX' },

  // Central & South America
  { city: 'Bogota', country: 'Colombia', timezone: 'America/Bogota', lat: 4.7110, lng: -74.0721, aliases: 'CO' },
  { city: 'Lima', country: 'Peru', timezone: 'America/Lima', lat: -12.0464, lng: -77.0428, aliases: 'PE' },
  { city: 'Panama City', country: 'Panama', timezone: 'America/Panama', lat: 8.9824, lng: -79.5199, aliases: 'PA' },
  { city: 'Santiago', country: 'Chile', timezone: 'America/Santiago', lat: -33.4489, lng: -70.6693, aliases: 'CL' },
  { city: 'Sao Paulo', country: 'Brazil', timezone: 'America/Sao_Paulo', lat: -23.5505, lng: -46.6333, aliases: 'Rio BRT BR' },
  { city: 'Buenos Aires', country: 'Argentina', timezone: 'America/Argentina/Buenos_Aires', lat: -34.6037, lng: -58.3816, aliases: 'AR ART' },
  { city: 'Caracas', country: 'Venezuela', timezone: 'America/Caracas', lat: 10.4806, lng: -66.9036, aliases: 'VE' },
  { city: 'Havana', country: 'Cuba', timezone: 'America/Havana', lat: 23.1136, lng: -82.3666, aliases: 'CU' },

  // Africa
  { city: 'Cairo', country: 'Egypt', timezone: 'Africa/Cairo', lat: 30.0444, lng: 31.2357, aliases: 'EG EET' },
  { city: 'Johannesburg', country: 'South Africa', timezone: 'Africa/Johannesburg', lat: -26.2041, lng: 28.0473, aliases: 'Cape Town SAST ZA' },
  { city: 'Lagos', country: 'Nigeria', timezone: 'Africa/Lagos', lat: 6.5244, lng: 3.3792, aliases: 'WAT NG' },
  { city: 'Nairobi', country: 'Kenya', timezone: 'Africa/Nairobi', lat: -1.2921, lng: 36.8219, aliases: 'EAT KE' },
  { city: 'Casablanca', country: 'Morocco', timezone: 'Africa/Casablanca', lat: 33.5731, lng: -7.5898, aliases: 'MA' },
  { city: 'Accra', country: 'Ghana', timezone: 'Africa/Accra', lat: 5.6037, lng: -0.1870, aliases: 'GH' },
  { city: 'Addis Ababa', country: 'Ethiopia', timezone: 'Africa/Addis_Ababa', lat: 9.0320, lng: 38.7469, aliases: 'ET' },
  { city: 'Algiers', country: 'Algeria', timezone: 'Africa/Algiers', lat: 36.7538, lng: 3.0588, aliases: 'DZ' },
  { city: 'Tunis', country: 'Tunisia', timezone: 'Africa/Tunis', lat: 36.8065, lng: 10.1815, aliases: 'TN' },

  // Australia & Pacific
  { city: 'Sydney', country: 'Australia', timezone: 'Australia/Sydney', lat: -33.8688, lng: 151.2093, aliases: 'AEST AEDT AU' },
  { city: 'Melbourne', country: 'Australia', timezone: 'Australia/Melbourne', lat: -37.8136, lng: 144.9631, aliases: 'AEST AEDT AU' },
  { city: 'Brisbane', country: 'Australia', timezone: 'Australia/Brisbane', lat: -27.4698, lng: 153.0251, aliases: 'AEST AU' },
  { city: 'Perth', country: 'Australia', timezone: 'Australia/Perth', lat: -31.9505, lng: 115.8605, aliases: 'AWST AU' },
  { city: 'Adelaide', country: 'Australia', timezone: 'Australia/Adelaide', lat: -34.9285, lng: 138.6007, aliases: 'ACST AU' },
  { city: 'Darwin', country: 'Australia', timezone: 'Australia/Darwin', lat: -12.4634, lng: 130.8456, aliases: 'ACST AU' },
  { city: 'Auckland', country: 'New Zealand', timezone: 'Pacific/Auckland', lat: -36.8485, lng: 174.7633, aliases: 'Wellington NZST NZDT NZ' },
  { city: 'Suva', country: 'Fiji', timezone: 'Pacific/Fiji', lat: -18.1416, lng: 178.4419, aliases: 'FJ' },
  { city: 'Guam', country: 'USA', timezone: 'Pacific/Guam', lat: 13.4443, lng: 144.7937, aliases: 'ChST' },

  // Universal
  { city: 'UTC', country: 'Universal', timezone: 'UTC', lat: 0, lng: 0, aliases: 'GMT Coordinated Universal Time Zulu' }
];

export const CITY_COORDS_BY_TZ = CURATED_CITIES.reduce((acc, item) => {
  if (!acc[item.timezone]) {
    acc[item.timezone] = { lat: item.lat, lng: item.lng, city: item.city, country: item.country };
  }
  return acc;
}, {});

export function getCityLabel(timezone) {
  if (!timezone) return 'UTC';
  if (CITY_COORDS_BY_TZ[timezone]?.city) {
    return CITY_COORDS_BY_TZ[timezone].city;
  }
  const last = String(timezone).split('/').pop() || timezone;
  return last.replace(/_/g, ' ');
}

export function getCountryLabel(timezone) {
  return CITY_COORDS_BY_TZ[timezone]?.country || (String(timezone).includes('/') ? String(timezone).split('/')[0] : '');
}

let cachedAllIana = null;
function getAllIanaZones() {
  if (cachedAllIana) return cachedAllIana;
  try {
    cachedAllIana = typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : CURATED_CITIES.map((c) => c.timezone);
  } catch (_) {
    cachedAllIana = CURATED_CITIES.map((c) => c.timezone);
  }
  return cachedAllIana;
}

/**
 * Search curated cities and all IANA timezones by city, country, alias, or IANA string.
 */
export function searchCitiesAndTimezones(query, excludeZones = [], limit = 12) {
  const q = String(query || '').trim().toLowerCase();
  const excluded = new Set(excludeZones || []);
  const results = [];
  const seenTz = new Set();

  for (const item of CURATED_CITIES) {
    if (excluded.has(item.timezone) || seenTz.has(item.timezone)) continue;
    const hay = `${item.city} ${item.country} ${item.timezone} ${item.aliases || ''}`.toLowerCase();
    if (!q || hay.includes(q)) {
      seenTz.add(item.timezone);
      results.push(item);
      if (results.length >= limit) return results;
    }
  }

  if (q) {
    for (const tz of getAllIanaZones()) {
      if (excluded.has(tz) || seenTz.has(tz)) continue;
      const city = getCityLabel(tz);
      const hay = `${city} ${tz}`.toLowerCase();
      if (hay.includes(q)) {
        seenTz.add(tz);
        results.push({
          city,
          country: getCountryLabel(tz),
          timezone: tz,
          lat: CITY_COORDS_BY_TZ[tz]?.lat ?? 0,
          lng: CITY_COORDS_BY_TZ[tz]?.lng ?? 0
        });
        if (results.length >= limit) return results;
      }
    }
  }

  return results;
}
