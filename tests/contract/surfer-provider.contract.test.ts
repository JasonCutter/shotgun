import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { surferProviderContracts } from '../helpers/surfer-provider-contracts.js';
surferProviderContracts(
  'Surfer provider durable memory contract',
  () => new InMemorySurferExecutionStore(),
);
