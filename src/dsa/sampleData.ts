/**
 * Sample datasets strictly scoped to the interactive DSA Lab visualizers.
 * These entries are NEVER inserted into PostgreSQL or displayed as real
 * registered users, search results, or private conversations.
 */

export const SAMPLE_HASHMAP_ENTRIES: Array<{ key: string; value: string }> = [
  { key: 'aisha', value: 'Aisha Khan · CS-301' },
  { key: 'bilal', value: 'Bilal Ahmed · SE-204' },
  { key: 'claire', value: 'Claire Lin · DS-402' },
  { key: 'danish', value: 'Danish Raza · CS-301' },
  { key: 'elena', value: 'Elena Park · AI-310' },
  { key: 'farhan', value: 'Farhan Ali · CS-210' },
  { key: 'grace', value: 'Grace Okafor · SE-204' },
];

export const SAMPLE_TRIE_USERNAMES: string[] = [
  'algo',
  'alice',
  'alicia',
  'amir',
  'amina',
  'bilal',
  'bina',
  'dev',
  'devon',
  'danish',
  'sara',
  'samir',
];

export const SAMPLE_GRAPH_USERS: Array<{ id: string; label: string }> = [
  { id: 'aisha', label: 'Aisha' },
  { id: 'bilal', label: 'Bilal' },
  { id: 'claire', label: 'Claire' },
  { id: 'danish', label: 'Danish' },
  { id: 'elena', label: 'Elena' },
  { id: 'farhan', label: 'Farhan' },
  { id: 'grace', label: 'Grace' },
  { id: 'hamza', label: 'Hamza' },
];

export const SAMPLE_GRAPH_EDGES: Array<[string, string]> = [
  ['aisha', 'bilal'],
  ['aisha', 'claire'],
  ['aisha', 'danish'],
  ['bilal', 'elena'],
  ['bilal', 'danish'],
  ['claire', 'farhan'],
  ['danish', 'grace'],
  ['elena', 'hamza'],
  ['farhan', 'grace'],
  ['grace', 'hamza'],
];

export const SAMPLE_QUEUE_MESSAGES: Array<{ sender: string; text: string }> = [
  { sender: '@aisha', text: 'Reviewed the HashMap collision notes' },
  { sender: '@bilal', text: 'Uploaded Trie diagram to folder' },
  { sender: '@claire', text: 'Ready for BFS walkthrough?' },
];

export const SAMPLE_STACK_ACTIONS: Array<{ action: string; detail: string }> = [
  { action: 'Navigate', detail: 'Opened Chats' },
  { action: 'Search', detail: 'Searched prefix "al"' },
  { action: 'Open Lab', detail: 'Visited Graph Visualizer' },
];

export const SAMPLE_SORT_ARRAY: number[] = [64, 25, 82, 14, 47, 93, 31, 58, 19, 76, 42, 11, 69, 36];

export const SAMPLE_SORT_USERNAMES: Array<{ username: string; fullName: string }> = [
  { username: 'zainab', fullName: 'Zainab Tariq' },
  { username: 'amir', fullName: 'Amir Siddiqui' },
  { username: 'nina', fullName: 'Nina Patel' },
  { username: 'bilal', fullName: 'Bilal Ahmed' },
  { username: 'maya', fullName: 'Maya Chen' },
  { username: 'danish', fullName: 'Danish Raza' },
  { username: 'claire', fullName: 'Claire Lin' },
];
