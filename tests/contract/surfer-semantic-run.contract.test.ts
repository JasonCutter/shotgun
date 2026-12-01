import { InMemorySurferSemanticRunStore } from '../../adapters/surfer-semantic-run-in-memory/src/index.js';
import { semanticRunContracts } from '../helpers/surfer-semantic-run-contracts.js';
semanticRunContracts('Semantic batch memory contract', () => new InMemorySurferSemanticRunStore());
