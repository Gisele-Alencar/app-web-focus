import type { FocusDataRepository } from './contracts';
import { firestoreRepository } from './firestoreRepository';

/**
 * Single data access export point.
 * Swap to a PostgreSQL repository implementation here when migrating databases.
 */
export const dataRepository: FocusDataRepository = firestoreRepository;
