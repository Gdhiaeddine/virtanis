import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { CatalogService } from './catalog.service.js';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /**
   * Public hosting catalog: selling prices and resource limits only. Never
   * exposes supplier costs, provider credentials or internal provider metadata.
   */
  @Public()
  @Get('hosting')
  getHostingCatalog() {
    return this.catalog.getPublicCatalog();
  }
}
