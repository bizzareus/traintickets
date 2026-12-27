import { Controller, Get, Head, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AppService } from './app.service';

const RFC9727_MEDIA_TYPE =
  'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

function getBackendCatalog(frontendOrigin: string, apiOrigin: string) {
  const baseUrl = frontendOrigin.replace(/\/+$/, '');
  const apiBaseUrl = apiOrigin.replace(/\/+$/, '');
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
      docTitle: 'LastBerth Railway Booking Guides and Documentation',
    },
    {
      anchor: `${apiBaseUrl}/api/booking-v2/pnr`,
      docHref: `${baseUrl}/pnr-status`,
      docTitle: 'Live PNR Status and Waitlist Confirmation Prediction',
    },
    {
      anchor: `${baseUrl}/api/chart-times-data`,
      docHref: `${baseUrl}/chart-times`,
      docTitle: 'Station-by-Station Train Chart Preparation Schedules',
      isWeb: true,
    },
    {
      anchor: `${apiBaseUrl}/api/booking-v2/trains/search`,
      docHref: baseUrl,
      docTitle: 'LastBerth Train Search and Seat Availability Finder',
    },
    {
      anchor: `${apiBaseUrl}/api/booking-v2/stations/suggest`,
      docHref: baseUrl,
      docTitle: 'LastBerth Station Directory and Search',
    },
  ];

  return {
    linkset: endpoints.map(({ anchor, docHref, docTitle, isWeb }) => ({
      anchor,
      'service-desc': [
        {
          href: openApiSpecUrl,
          type: 'application/json',
          title: 'LastBerth OpenAPI 3.1 Specification',
        },
      ],
      'service-doc': [{ href: docHref, type: 'text/html', title: docTitle }],
      status: [
        {
          href: isWeb ? webHealthUrl : apiHealthUrl,
          type: 'application/json',
          title: isWeb
            ? 'LastBerth Web API Health Check'
            : 'LastBerth Backend API Health Check',
        },
      ],
    })),
  };
}

function resolveCatalogOrigins() {
  const frontendOrigin = (
    process.env.FRONTEND_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://lastberth.com'
  ).replace(/\/+$/, '');
  const apiOrigin = (
    process.env.API_URL || 'https://api.lastberth.com'
  ).replace(/\/+$/, '');
  return { frontendOrigin, apiOrigin };
}

function setCatalogHeaders(res: Response, frontendOrigin: string) {
  res.setHeader('Content-Type', RFC9727_MEDIA_TYPE);
  res.setHeader(
    'Link',
    `<${frontendOrigin}/.well-known/api-catalog>; rel="self", <${frontendOrigin}/.well-known/api-catalog>; rel="api-catalog"`,
  );
  res.setHeader('Access-Control-Allow-Origin', '*');
}

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get(['health', 'api/health'])
  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'lastberth-backend',
    };
  }

  @Get('.well-known/api-catalog')
  getApiCatalog(@Res() res: Response) {
    const { frontendOrigin, apiOrigin } = resolveCatalogOrigins();
    setCatalogHeaders(res, frontendOrigin);
    res.json(getBackendCatalog(frontendOrigin, apiOrigin));
  }

  @Head('.well-known/api-catalog')
  headApiCatalog(@Res() res: Response) {
    const { frontendOrigin } = resolveCatalogOrigins();
    setCatalogHeaders(res, frontendOrigin);
    res.end();
  }
}
