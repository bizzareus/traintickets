import { getApiBaseUrl, getBaseUrl } from "@/lib/site-url";

export interface LinksetTarget {
  href: string;
  type?: string;
  title?: string;
}

export interface ApiCatalogEntry {
  anchor: string;
  "service-desc": LinksetTarget[];
  "service-doc"?: LinksetTarget[];
  status?: LinksetTarget[];
  "service-meta"?: LinksetTarget[];
}

export interface ApiCatalogLinkset {
  linkset: ApiCatalogEntry[];
}

export const RFC9727_MEDIA_TYPE =
  'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

/**
 * Builds the RFC 9727 Linkset JSON payload representing the published API catalog.
 */
export function buildApiCatalog(
  origin?: string,
  apiOrigin?: string,
): ApiCatalogLinkset {
  const baseUrl = origin ? origin.replace(/\/+$/, "") : getBaseUrl();
  const apiBaseUrl = apiOrigin
    ? apiOrigin.replace(/\/+$/, "")
    : getApiBaseUrl();
  const openApiSpecUrl = `${baseUrl}/openapi.json`;
  const webHealthUrl = `${baseUrl}/api/health`;
  const apiHealthUrl = `${apiBaseUrl}/api/health`;

  const endpoints: Array<{
    anchor: string;
    docHref: string;
    docTitle: string;
    isWeb?: boolean;
  }> = [
    {
      anchor: `${apiBaseUrl}/api/booking-v2/alternate-paths`,
      docHref: `${baseUrl}/blog`,
      docTitle: "LastBerth Railway Booking Guides and Documentation",
    },
    {
      anchor: `${apiBaseUrl}/api/booking-v2/pnr`,
      docHref: `${baseUrl}/pnr-status`,
      docTitle: "Live PNR Status and Waitlist Confirmation Prediction",
    },
    {
      anchor: `${baseUrl}/api/chart-times-data`,
      docHref: `${baseUrl}/chart-times`,
      docTitle: "Station-by-Station Train Chart Preparation Schedules",
      isWeb: true,
    },
    {
      anchor: `${apiBaseUrl}/api/booking-v2/trains/search`,
      docHref: baseUrl,
      docTitle: "LastBerth Train Search and Seat Availability Finder",
    },
    {
      anchor: `${apiBaseUrl}/api/booking-v2/stations/suggest`,
      docHref: baseUrl,
      docTitle: "LastBerth Station Directory and Search",
    },
  ];

  return {
    linkset: endpoints.map(({ anchor, docHref, docTitle, isWeb }) => ({
      anchor,
      "service-desc": [
        {
          href: openApiSpecUrl,
          type: "application/json",
          title: "LastBerth OpenAPI 3.1 Specification",
        },
      ],
      "service-doc": [{ href: docHref, type: "text/html", title: docTitle }],
      status: [
        {
          href: isWeb ? webHealthUrl : apiHealthUrl,
          type: "application/json",
          title: isWeb
            ? "LastBerth Web API Health Check"
            : "LastBerth Backend API Health Check",
        },
      ],
    })),
  };
}
