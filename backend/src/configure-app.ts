import { INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpErrorFilter } from './common/http-error.filter.js';

/**
 * HTTP settings that live outside the module graph, shared by `main.ts` and
 * the e2e tests (the testing app never runs `main.ts`).
 */
export function configureApp(app: INestApplication) {
  app.useGlobalFilters(new HttpErrorFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  // The frontend calls `/api/...`; the proxies forward those paths verbatim.
  app.setGlobalPrefix('api');
}
