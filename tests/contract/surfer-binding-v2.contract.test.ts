import { InMemorySurferBindingStoreV2 } from '../../adapters/surfer-binding-in-memory/src/index.js';
import { surferBindingContracts } from '../helpers/surfer-binding-contracts.js';
surferBindingContracts('Surfer v2 binding memory', () => new InMemorySurferBindingStoreV2());
