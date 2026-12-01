import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { surferExecutionContracts } from '../helpers/surfer-execution-contracts.js';
surferExecutionContracts(
  'Surfer execution memory contract',
  () => new InMemorySurferExecutionStore(),
);
