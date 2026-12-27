import { Module, Provider } from '@nestjs/common';

import { ProviderCredentialService } from './provider-credential.service.js';
import { IDnsProvider } from './dns-provider.interface.js';

import { IRegistrar } from './registrar.interface.js';
import { ManualDzRegistrar } from './manual-dz-registrar.js';
import { RegistrarSelectionService } from './registrar-selection.service.js';

/** Token symbol for DI - registrar adapter */
export const REGISTRAR = Symbol('REGISTRAR');

/** Factory to create a registrar adapter - uses credential service */
export const RegistrarFactory: Provider = {
  provide: REGISTRAR,
  useFactory: (credentialService: ProviderCredentialService): IRegistrar => {
    // For now the default registrar is the manual .dz processor. Future
    // registrars (ENOM, Namecheap, etc.) can be selected here based on
    // credentials stored in ProviderCredentialService.
    return new ManualDzRegistrar();
  },
  inject: [ProviderCredentialService],
};

/**
 * Module that provides registrar adapters.
 *
 * RegistrarCredentialService stays private to this module: consumers use the
 * REGISTRAR adapter token and RegistrarSelectionService and never touch
 * decrypted registrar secrets directly.
 */
@Module({
  providers: [
    ProviderCredentialService,
    RegistrarSelectionService,
    RegistrarFactory,
  ],
  exports: [
    REGISTRAR,
    RegistrarSelectionService,
  ],
})
export class RegistrarsModule {}
