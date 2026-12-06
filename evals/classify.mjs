// Re-export the shared classifier for evaluations (single source of truth).
export {
  classify,
  findProduct,
  normalize,
  isAffirmative,
  isNegative,
  INTENTS,
} from '../engine/src/classifier.mjs';
