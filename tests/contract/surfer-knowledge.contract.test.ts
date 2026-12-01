import { InMemorySurferKnowledgeStore } from '../../adapters/surfer-knowledge-in-memory/src/index.js';
import { surferKnowledgeContracts } from '../helpers/surfer-knowledge-contracts.js';

surferKnowledgeContracts(
  'Surfer knowledge memory adapter contract',
  () => new InMemorySurferKnowledgeStore(),
);
