/**
 * Phase 0: Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */

export interface DirtyDozenScenario {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenScenario[] = [
  {
    id: 1,
    name: 'Cross-User Profile Read',
    operation: 'get',
    path: 'users/userA',
    authUid: 'userB',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'User Directory Enumeration',
    operation: 'list',
    path: 'users',
    authUid: 'userA',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    operation: 'create',
    path: 'users/userA',
    authUid: 'userA',
    payload: {
      uid: 'userB',
      username: 'spoofer',
      usernameLower: 'spoofer',
      authProvider: 'password',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Profile',
    operation: 'create',
    path: 'users/userA',
    authUid: 'userA',
    payload: {
      uid: 'userA',
      username: 'player1',
      usernameLower: 'player1',
      authProvider: 'password',
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Save Update',
    operation: 'update',
    path: 'users/userA/bloques/current',
    authUid: 'userA',
    payload: {
      bestScore: 1000,
      ghostField: 'exploit',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Timestamp Forgery on Create',
    operation: 'create',
    path: 'users/userA',
    authUid: 'userA',
    payload: {
      uid: 'userA',
      username: 'player1',
      usernameLower: 'player1',
      authProvider: 'password',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable createdAt Mutation',
    operation: 'update',
    path: 'users/userA/ecoBlower/current',
    authUid: 'userA',
    payload: {
      createdAt: '2021-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerId Mutation',
    operation: 'update',
    path: 'users/userA/bloques/current',
    authUid: 'userA',
    payload: {
      ownerId: 'userB',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path Variable / ID Poisoning',
    operation: 'create',
    path: 'users/userA/bloques/malicious_slot_id',
    authUid: 'userA',
    payload: {
      ownerId: 'userA',
      bestScore: 500,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Array Exhaustion (Denial of Wallet)',
    operation: 'update',
    path: 'users/userA/bloques/current',
    authUid: 'userA',
    payload: {
      fieldCells: Array.from({ length: 500 }, () => 1),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Type Poisoning',
    operation: 'update',
    path: 'users/userA/bloques/current',
    authUid: 'userA',
    payload: {
      bestScore: 'not-a-number',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned Save Creation',
    operation: 'create',
    path: 'users/missingUserParent/ecoBlower/current',
    authUid: 'missingUserParent',
    payload: {
      ownerId: 'missingUserParent',
      version: 3,
      started: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
