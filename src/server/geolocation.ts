import { geolocation } from "@vercel/functions";

export interface LocationHints {
  latitude?: string;
  longitude?: string;
  city?: string;
  country?: string;
}

export function getLocationHints(request: Request): LocationHints {
  // Mock geolocation data for development
  if (process.env.NODE_ENV === "development") {
    const mockHeaders = new Headers(request.headers);
    mockHeaders.set("x-vercel-ip-country", "US");
    mockHeaders.set("x-vercel-ip-country-region", "CA");
    mockHeaders.set("x-vercel-ip-city", "Rancho Santa Margarita");
    mockHeaders.set("x-vercel-ip-latitude", "33.6411");
    mockHeaders.set("x-vercel-ip-longitude", "-117.6031");
    
    const mockRequest = new Request(request.url, {
      method: "GET",
      headers: mockHeaders,
    });
    
    const { longitude, latitude, city, country } = geolocation(mockRequest);
    return { longitude, latitude, city, country };
  }

  // Use real geolocation in production
  const { longitude, latitude, city, country } = geolocation(request);
  return { longitude, latitude, city, country };
}

export function getLocationPrompt(locationHints: LocationHints): string {
  if (!locationHints.city && !locationHints.country) {
    return "";
  }

  return `
## User Location Context
${locationHints.latitude && locationHints.longitude 
  ? `- Coordinates: ${locationHints.latitude}, ${locationHints.longitude}` 
  : ""
}${locationHints.city ? `\n- City: ${locationHints.city}` : ""}${locationHints.country ? `\n- Country: ${locationHints.country}` : ""}

When the user asks about local information (restaurants, weather, events, services "near me", etc.), use this location context to provide relevant, location-specific results.
`;
}